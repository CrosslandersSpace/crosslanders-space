/** What the export says about characters: from source records to web records. Every field is written out here. */
import type { CharacterLore, GiftReaction, LoreRelation, Nature } from '../../src/lib/contracts/lore.ts';
import { LORE_RELATIONS, type NATURES } from '../../src/lib/contracts/lore.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import type { LabelRef, Target, WebEntity } from '../../src/lib/contracts/web.ts';
import { claimReader, type ReferenceState, type Resolver } from './claims.ts';
import type { CharacterLoreSource, NatureSource, QuestConnectionsSource } from './lore-source.ts';
import { Rejected } from './problems.ts';
import { fieldOf, later } from './recorded.ts';
import type { Claim } from '../../src/lib/contracts/systems.ts';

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
export function addLore(rows: Row[], quests: { connections?: QuestConnectionsSource }[], entities: WebEntity[], resolver: Resolver, words: (key: string) => LabelRef): void {
	const { claim, neverConfirmed, given, slot } = claimReader(resolver);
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
		const [one, other] = both;
		if (one?.state === 'conflict' && other?.state === 'conflict') {
			// The page has both sides and takes none. What each rests on is in the value, so only the shared reason is left.
			const [byPerson, bySpirit] = [person!.evidence_class, spirit!.evidence_class];
			const reasons = one.reasons.filter((r) => other.reasons.includes(r));
			if (byPerson === 'game_text' && bySpirit === 'game_text') return { state: 'conflict', value: 'both_stated', reasons };
			if (byPerson === 'tag' && bySpirit === 'game_text') return { state: 'conflict', value: 'person_by_tag', reasons };
			if (byPerson === 'game_text' && bySpirit === 'tag') return { state: 'conflict', value: 'spirit_by_tag', reasons };
		}
		if (both.length > 1 || one?.state === 'conflict') problems.hold('person_and_spirit', 'characters[]');
		return one ?? null;
	};

	const shown = shownByQuests(entities);
	/** An export without this one kind of relation says nothing about it. */
	const knowsLookalike = rows.some((r) => r.relations?.some((o) => o.spoiler !== undefined));
	/** `unsaid`: nothing speaks against it, and the page of the quest does not say it. */
	const shownAs = (kind: LoreRelation['kind'], self: string, who: string | null, id: number): 'said' | 'unsaid' | null => {
		const quest = shown.get(String(id));
		if (!quest) return null;
		if (kind === 'level_quest') return who !== null && quest.giver === who && quest.levelsOf.has(self) ? 'said' : null;
		if (quest.giver !== self) return null;
		const said = who === null ? kind === 'speaks' && quest.unknownSpeaker : (kind === 'speaks' ? quest.speakers : quest.aims).has(who);
		return said ? 'said' : 'unsaid';
	};
	const relations = (self: string, all: NonNullable<Row['relations']>): Pick<Required<CharacterLore>, 'relations' | 'sameName'> & Pick<CharacterLore, 'lookalike'> => {
		const where = 'characters[].relations[]';
		const found = new Map<LoreRelation['kind'], LoreRelation>();
		let sameName: CharacterLore['sameName'] = null;
		let lookalike: CharacterLore['lookalike'] = null;
		for (const raw of all) {
			const { relation, evidence_class, character = null, quests: named = null, quests_not_in_package: rest = null, characters = null, same_figure = null, spoiler = null } = raw;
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
			if (relation === 'same_key_and_looks_as_target_in') {
				neverConfirmed(raw, where);
				// It is about somebody's part in a story and names nobody, so its warning has to be there.
				if (lookalike || character || characters || spoiler !== true || (evidence_class !== null && evidence_class !== 'same_name_key_and_model'))
					throw new Rejected('value_contradicts_its_state', where);
				const found = claim(raw, [evidence_class, named, rest, same_figure], where, () => {
					given(same_figure, where);
					return given(named, where).map((q) => target('resolved', q.quest_id, where, 'quest'));
				});
				// All of its quests can be ones that are not published.
				lookalike = found.value?.length === 0 ? null : found;
				continue;
			}
			if (characters || same_figure || (evidence_class !== null && evidence_class !== 'config_reference')) throw new Rejected('value_contradicts_its_state', where);
			const read = claim(raw, [evidence_class, character, named, rest], where, () => {
				const other = given(character, where);
				return { who: target(other.reference_state, other.character_id, where, 'character'), quests: given(named, where) };
			});
			if (!read.value) continue;
			const kind = KINDS[relation];
			const { who, quests: list } = read.value;
			// Whom an objective names beside its own aim, like the one who gets something, is in no record of a quest. It can be
			// shown if the export says whether it tells what happens.
			const as = list.map((q) => shownAs(kind, self, characterOf(who), q.quest_id));
			const known = list.filter((_, i) => as[i] === 'said' || (as[i] === 'unsaid' && spoiler !== null));
			if (known.length < list.length) problems.warn('relation_not_on_quest_page', where);
			if (known.length === 0) continue;
			const group = found.get(kind) ?? { kind, others: [], withoutId: 0 };
			found.set(kind, group);
			if (spoiler) group.spoiler = true;
			if (spoiler !== null && as.includes('unsaid')) group.unsaid = true;
			if (who.state === 'resolved') group.others.push({ who, quests: known.map((q) => target('resolved', q.quest_id, where, 'quest')) });
			else group.withoutId++;
		}
		const groups = LORE_RELATIONS.flatMap((kind) => found.get(kind) ?? []);
		return { relations: groups.length > 0 ? groups : null, sameName, ...(knowsLookalike && { lookalike }) };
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

	/** What the person says about a gift. The page of the person has what is liked from the settings already. */
	const reactions = (raw: NonNullable<Row['gift_reactions']>): Claim<GiftReaction[]> => {
		const where = 'characters[].gift_reactions';
		return claim(raw, [raw.reactions], where, () =>
			given(raw.reactions, where).map(({ character_id: person = null, choice, one_of, ...thing }): GiftReaction => {
				const things = [thing.item_id, person, choice, thing.tag_refs.length > 0 ? thing.tag_refs : null].filter((t) => t !== null);
				if (things.length > 1) throw new Rejected('entry_names_two_things', where);
				const given = (item: number | null, character: number | null, state: ReferenceState | null) => {
					if (item !== null && character !== null) throw new Rejected('entry_names_two_things', where);
					return character === null ? target(state, item, where, 'item') : target(state, character, where, 'character');
				};
				if (one_of.length === 0 || one_of.some((script) => script.length === 0)) throw new Rejected('value_contradicts_its_state', where);
				const oneOf = one_of.map((script) =>
					script.map((t): LabelRef => {
						if ((t.text_key === null) !== (t.reference_state === 'unavailable')) throw new Rejected('reference_contradicts_its_state', where);
						return t.text_key === null ? { state: 'unavailable' } : words(t.text_key);
					})
				);
				if (choice) return { to: { options: choice.map((c) => given(c.item_id, c.character_id ?? null, c.reference_state)) }, oneOf };
				if (thing.tag_refs.length === 0) return { to: { target: given(thing.item_id, person, thing.reference_state) }, oneOf };
				const to = slot({ ...thing, choice }, null, where);
				if (to.kind !== 'condition') throw new Rejected('entry_names_two_things', where);
				return { to: { tags: to.tags ?? [] }, oneOf };
			})
		);
	};

	const hasNature = fieldOf(rows, 'person') || fieldOf(rows, 'spirit');
	const hasRelations = fieldOf(rows, 'relations');
	const hasReactions = fieldOf(rows, 'gift_reactions');
	const byId = new Map(rows.map((r) => [String(r.id), r]));
	for (const e of entities) {
		const row = e.type === 'character' && byId.get(e.id);
		if (!row) continue;
		if (row.connections) compare(e.id, row.connections);
		Object.assign(e, {
			...(hasNature && { nature: nature(row) }),
			...(hasRelations && relations(e.id, row.relations ?? [])),
			...later('giftReactions', hasReactions, row.gift_reactions, reactions)
		} satisfies CharacterLore);
	}
}
