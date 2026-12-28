/** What is closed and what opens it: from source records to web records. Every field is written out here. */
import type { Feature, Gate, Opener, QuestOpening } from '../../src/lib/contracts/openings.ts';
import type { Claim } from '../../src/lib/contracts/systems.ts';
import type { LabelRef, Target } from '../../src/lib/contracts/web.ts';
import { claimReader, type ReferenceState, type Resolver } from './claims.ts';
import type { FeatureSource, OpenedBySource, QuestUnlocksSource } from './openings-source.ts';
import { Rejected } from './problems.ts';

const AS = { listed_by_a_step: 'step', condition_of_the_unlock: 'reward' } as const;

/** `named`: the label of a feature by its key. It has a number even if the game has no name for it. */
export function openingsReader(resolver: Resolver, named: (key: string) => LabelRef) {
	const { claim, neverConfirmed, given } = claimReader(resolver);
	const { target } = resolver;

	const nameOf = ({ key, name_ref: ref }: Pick<FeatureSource, 'key' | 'name_ref'>, where: string): LabelRef => {
		const name = named(key);
		if (ref !== null && ref.id !== key) throw new Rejected('reference_contradicts_its_state', where);
		if ((ref !== null) !== (name.state === 'resolved')) throw new Rejected('resolved_reference_is_missing', where);
		return name;
	};
	const feature = (raw: FeatureSource, where: string): Feature => ({
		name: nameOf(raw, where),
		opens:
			raw.opens &&
			raw.opens.map((o) => {
				if ((o.recipe_refs === undefined) !== (o.recipes_state === undefined) || (o.recipe_refs && o.recipe_refs.length !== o.count))
					throw new Rejected('value_contradicts_its_state', where);
				return {
					what: o.kind,
					count: o.count,
					...(o.station && { station: target(o.station.reference_state, o.station.item_id, where, 'item') }),
					...(o.recipe_refs && {
						recipes: { state: o.recipes_state!, refs: o.recipe_refs.map((r) => target(r.reference_state, r.recipe_id, where, 'recipe')) }
					})
				};
			}),
		use: raw.use
	});
	/** A feature is never a published item. */
	const unlock = (thing: Target, raw: FeatureSource | null | undefined, where: string) => {
		if (raw && thing.state === 'resolved') throw new Rejected('entry_names_two_things', where);
		return { ...thing, ...(raw && { feature: feature(raw, where) }) };
	};

	const quest = (raw: QuestUnlocksSource): Claim<QuestOpening[]> => {
		const where = 'quests[].unlocks';
		neverConfirmed(raw, where);
		return claim(raw, [raw.entries], where, () =>
			given(raw.entries, where).map((e) => ({
				as: AS[e.basis],
				stage: e.stage,
				unlock: unlock(target(e.reference_state, e.item_id, where, 'item'), e.feature, where)
			}))
		);
	};

	const openerOf = (b: OpenedBySource[number]['by'][number], where: string): Opener => {
		const to = (state: ReferenceState, id: number | null | undefined, type: 'progression' | 'quest') => target(state, id ?? null, where, type);
		if (b.kind === 'progression_level') return { target: to(b.reference_state, b.progression_id, 'progression'), level: given(b.level ?? null, where) };
		return { target: to(b.reference_state, b.quest_id, 'quest'), stage: b.stage ?? null, as: AS[given(b.basis ?? null, where)] };
	};
	const gates = (raw: OpenedBySource): Claim<Gate>[] => {
		const where = 'items[].opened_by';
		return raw.map((g) => {
			if (g.feature && g.item_ref) throw new Rejected('entry_names_two_things', where);
			return claim(g, [g.what], where, () => ({
				what: g.what,
				...(g.feature && { needs: { name: nameOf(g.feature, where) } }),
				...(g.item_ref && { needs: { item: target(g.item_ref.reference_state, g.item_ref.item_id, where, 'item') } }),
				by: g.by.map((b) => ({ opener: openerOf(b, where), state: b.state }))
			}));
		});
	};
	return { unlock, quest, gates };
}
