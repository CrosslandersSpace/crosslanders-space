/** What the export says about characters: from source records to web records. Every field is written out here. */
import type { CharacterLore, LoreRelation, Nature } from '../../src/lib/contracts/lore.ts';
import { LORE_RELATIONS, type NATURES } from '../../src/lib/contracts/lore.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { Target, WebEntity } from '../../src/lib/contracts/web.ts';
import { claimReader, type Resolver } from './claims.ts';
import type { CharacterLoreSource, NatureSource, QuestConnectionsSource } from './lore-source.ts';
import { Rejected } from './problems.ts';
import { fieldOf } from './recorded.ts';

const KINDS = { speaks_in_quest_of: 'speaks', target_in_quest_of: 'aim', gives_quest_in_friendship_of: 'level_quest' } as const;
type Row = { id: number } & CharacterLoreSource;
type Shown = { giver: string | null; speakers: Set<string>; unknownSpeaker: boolean; aims: Set<string>; levelsOf: Set<string> };

const characterOf = (t: Target | { state: 'several' }) => ('ref' in t && t.ref.type === 'character' ? t.ref.id : null);

/** What the pages of the quests show already. A relation that says more is not published. */
function shownByQuests(entities: WebEntity[]): Map<string, Shown> {
	const owners = new Map(entities.flatMap((e) => (e.type === 'progression' ? [[e.id, characterOf(e.character)] as const] : [])));
	return new Map(
		entities.flatMap((e) => {
			if (e.type !== 'quest') return [];
			const rows = referencesOf([e]).filter((r) => r.to.type === 'character');
			const by = (kind: 'speaker' | 'quest') => new Set(rows.flatMap((r) => (r.kind === kind ? r.to.id : [])));
			const levelsOf = e.progressions.flatMap(({ target }) => (target.state === 'resolved' ? (owners.get(target.ref.id) ?? []) : []));
			return [
				[
					e.id,
					{
						giver: characterOf(e.giver),
						speakers: by('speaker'),
						unknownSpeaker: (e.speakers ?? []).some((s) => s.state !== 'resolved'),
						aims: by('quest'),
						levelsOf: new Set(levelsOf)
					}
				] as const
			];
		})
	);
}

/** Adds the facts to the characters. `entities`: all of the package, as nothing here may say more than they do. */
export function addLore(rows: Row[], quests: { connections?: QuestConnectionsSource }[], entities: WebEntity[], resolver: Resolver): void {
	const { claim, neverConfirmed, given } = claimReader(resolver);
	const { target, problems } = resolver;

	const natureOf = (raw: NatureSource, value: (typeof NATURES)[number], where: string): Nature => {
		const evidence = raw.evidence ?? [];
		const stated = evidence.some((e) => e.states_it);
		if (evidence.some((e) => e.states_it && e.kind !== 'game_text') || stated !== (raw.evidence_class === 'game_text'))
			throw new Rejected('value_contradicts_its_state', where);
		if (!stated) neverConfirmed(raw, where);
		return claim(raw, [raw.evidence_class, raw.evidence], where, () => {
			given(raw.evidence_class, where);
			return value;
		});
	};
	const nature = ({ person, spirit }: Row): Nature | null => {
		const both = [person && natureOf(person, 'person', 'characters[].person'), spirit && natureOf(spirit, 'spirit', 'characters[].spirit')].filter((n) => !!n);
		// How to show both sides is not decided, so the export leaves them out.
		if (both.length > 1 || both.some((n) => n.state === 'conflict')) problems.hold('person_and_spirit', 'characters[]');
		return both[0] ?? null;
	};

	const shown = shownByQuests(entities);
	const isShown = (kind: LoreRelation['kind'], self: string, who: string | null, id: number) => {
		const quest = shown.get(String(id));
		if (!quest) return false;
		if (kind === 'level_quest') return who !== null && quest.giver === who && quest.levelsOf.has(self);
		if (quest.giver !== self) return false;
		if (who === null) return kind === 'speaks' && quest.unknownSpeaker;
		return (kind === 'speaks' ? quest.speakers : quest.aims).has(who);
	};
	const relations = (self: string, all: NonNullable<Row['relations']>): Pick<Required<CharacterLore>, 'relations' | 'sameName'> => {
		const where = 'characters[].relations[]';
		const found = new Map<LoreRelation['kind'], LoreRelation>();
		let sameName: CharacterLore['sameName'] = null;
		for (const raw of all) {
			const { relation, evidence_class, character = null, quests: named = null, quests_not_in_package: rest = null, characters = null, same_figure = null } = raw;
			if (relation === 'shares_name_key_with') {
				neverConfirmed(raw, where);
				if (sameName || character || named || rest !== null || evidence_class === 'config_reference') throw new Rejected('value_contradicts_its_state', where);
				sameName = claim(raw, [evidence_class, characters, same_figure], where, () => {
					given(same_figure, where);
					const others = given(characters, where).map((c) => target(c.reference_state, c.character_id, where, 'character'));
					if (others.length === 0) throw new Rejected('value_contradicts_its_state', where);
					return others.length;
				});
				continue;
			}
			if (characters || same_figure || evidence_class === 'same_name_key') throw new Rejected('value_contradicts_its_state', where);
			const read = claim(raw, [evidence_class, character, named, rest], where, () => {
				const other = given(character, where);
				return { who: target(other.reference_state, other.character_id, where, 'character'), quests: given(named, where) };
			});
			if (!read.value) continue;
			const kind = KINDS[relation];
			const { who, quests: list } = read.value;
			const known = list.filter((q) => isShown(kind, self, characterOf(who), q.quest_id));
			if (known.length < list.length) problems.warn('relation_not_on_quest_page', where);
			if (known.length === 0) continue;
			const group = found.get(kind) ?? { kind, others: [], withoutId: 0 };
			found.set(kind, group);
			if (who.state === 'resolved') group.others.push({ who, quests: known.map((q) => target('resolved', q.quest_id, where, 'quest')) });
			else group.withoutId++;
		}
		const groups = LORE_RELATIONS.flatMap((kind) => found.get(kind) ?? []);
		return { relations: groups.length > 0 ? groups : null, sameName };
	};

	const progressions = new Map(entities.flatMap((e) => (e.type === 'progression' ? [[e.id, characterOf(e.character)] as const] : [])));
	/** The page lists its levels already. Here it is only looked whether they are the same. */
	const compare = (self: string, all: NonNullable<Row['connections']>) => {
		const where = 'characters[].connections[]';
		for (const raw of all)
			claim(raw, [raw.connections_of, raw.evidence_class, raw.progression], where, () => {
				const { progression_id, reference_state } = given(raw.progression, where);
				const to = target(reference_state, progression_id, where, 'progression');
				if (to.state === 'resolved' && progressions.get(to.ref.id) !== self) problems.warn('progression_does_not_name_character', where);
			});
	};
	// The page of the quest shows each of these references.
	for (const { connections: raw } of quests)
		if (raw) claim(raw, [raw.connections_of, raw.evidence_class, raw.shown_by], 'quests[].connections', () => null);

	const hasNature = fieldOf(rows, 'person') || fieldOf(rows, 'spirit');
	const hasRelations = fieldOf(rows, 'relations');
	const byId = new Map(rows.map((r) => [String(r.id), r]));
	for (const e of entities) {
		const row = e.type === 'character' && byId.get(e.id);
		if (!row) continue;
		if (row.connections) compare(e.id, row.connections);
		Object.assign(e, {
			...(hasNature && { nature: nature(row) }),
			...(hasRelations && relations(e.id, row.relations ?? []))
		} satisfies CharacterLore);
	}
}
