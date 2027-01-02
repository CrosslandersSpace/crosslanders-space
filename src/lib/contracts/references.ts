import type { Claim, ClaimState } from './systems.ts';
import { NAMED_AS, type EntityRef, type Slot, type Tags, type Target, type WebEntity } from './web.ts';

/**
 * How a record names another one, for the page of the named one. Only what that page does not have in its
 * own record. `quest`: in an objective; `speaker`: as who speaks in its texts, also if it is who gives it;
 * `completion`: as a quest that completion refers to; `recipe`: among the materials; `building`: among the
 * materials of what is built; `repair`: as what repairing a thing after a storm takes, and `care` as what else keeps it up, both also if
 * it is one of several that will do; `default_dye`: as the dye that an item has at first; `recipe_unlock`: as what the recipe of a
 * reward makes; `harvest`: as the tool; `sale`: as what selling gives; `guild_role`: in the settings of a role; `guide_step`: as a step of its guidance;
 * `festival_quest`: as the festival that it is likely for;
 * `quest_counterpart`: as what an objective is done with; `quest_handed_out`: as what an objective may hand out;
 * `goal_contribution`: as what counts for a shared goal; `goal_reward`: as a reward of a shared goal or a bounty;
 * `unlock`: as what can be used only when that item is unlocked;
 * `narrative_transition`: as where the story goes on; `unknown_relation`: in a way that the site has no words for.
 * A name that is alike is never a reason.
 */
export const REFERENCE_KINDS = [
	'quest',
	'speaker',
	'completion',
	'guide_step',
	'narrative_transition',
	'unknown_relation',
	'recipe',
	'building',
	'repair',
	'care',
	'default_dye',
	'unlock',
	'recipe_unlock',
	'offering',
	'harvest',
	'tournament',
	'goal_contribution',
	'goal_reward',
	'collection',
	'collection_reward',
	'guild_role',
	'sale',
	'festival_quest',
	'quest_counterpart',
	'quest_handed_out'
] as const;
export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

/** Why it is not simply this thing: a condition stands beside it, it is one of several, or it only meets a condition. */
export type ReferenceCondition = { kind: 'target' | 'condition'; tags: Tags } | { kind: 'choice'; options: number } | { kind: 'listed' };
/** A record that names a thing twice in one way has one row for it. */
export type ReferenceRow = {
	kind: ReferenceKind;
	from: EntityRef;
	to: EntityRef;
	/** Of the claim that names it. null: it is no claim. */
	state: ClaimState | null;
	/** Only of a recipe or a building. null: named without a condition. */
	condition: ReferenceCondition | null;
	/** Of a collection or a guild role: its place in the list of all of them, which is where it is shown. */
	listPosition: number | null;
};

type Named = Target | { state: string } | null | undefined;
const keyOf = (ref: EntityRef) => `${ref.type}|${ref.id}`;

/** The things that a slot can be, the most direct naming first. */
function* named(slots: Slot[]): Generator<[Named, ReferenceCondition | null]> {
	for (const s of slots) if (s.kind === 'target' && !s.conditional) yield [s.target, null];
	for (const s of slots) if (s.kind === 'target' && s.conditional) yield [s.target, { kind: 'target', tags: s.tags }];
	for (const s of slots) if (s.kind === 'choice') for (const t of s.items ?? []) yield [t, { kind: 'choice', options: s.options }];
	for (const s of slots) if (s.kind === 'condition') for (const t of s.matches ?? []) yield [t, { kind: 'condition', tags: s.tags }];
}

/** All of them, in the order of the records that name something. */
export function referencesOf(entities: WebEntity[]): ReferenceRow[] {
	const rows: ReferenceRow[] = [];
	let collections = 0;
	let roles = 0;
	for (const e of entities) {
		const seen = new Set<string>();
		const add = (kind: ReferenceKind, target: Named, types: EntityRef['type'][], more: Partial<ReferenceRow> = {}) => {
			if (!target || !('ref' in target) || !types.includes(target.ref.type)) return;
			const { type, id } = target.ref;
			const key = `${kind}|${keyOf(target.ref)}`;
			if (seen.has(key)) return;
			seen.add(key);
			rows.push({ kind, from: { type: e.type, id: e.id }, to: { type, id }, state: null, condition: null, listPosition: null, ...more });
		};
		const claimed = <T>(claim: Claim<T>, targetsOf: (value: T) => Named[], use: (target: Named, state: ClaimState) => void) => {
			if (claim.value !== null) for (const target of targetsOf(claim.value)) use(target, claim.state);
		};
		if (e.type === 'quest') {
			// The page of a person lists the quests that they give already.
			const giver = e.giver.state === 'resolved' ? keyOf(e.giver.ref) : null;
			const isGiver = (t: Named) => !!t && 'ref' in t && keyOf(t.ref) === giver;
			for (const { target, things } of e.objectives) {
				// The uses of an item have the quests that aim at it already.
				if (!isGiver(target)) add('quest', target, ['character', 'progression']);
				for (const thing of things ?? [])
					if ('target' in thing && !isGiver(thing.target)) add('quest', thing.target, ['character', 'item', 'progression']);
			}
			// A quest that aims at an item is among its uses or named above. That it may hand it out is another matter.
			const aims = new Set(
				e.objectives
					.flatMap((o): Named[] => [o.target, ...(o.things ?? []).map((t) => ('target' in t ? t.target : null))])
					.flatMap((t) => (t && 'ref' in t ? keyOf(t.ref) : []))
			);
			for (const as of NAMED_AS)
				for (const n of e.objectives.flatMap((o) => o.named ?? []))
					if (n.as === as && (as === 'handed_out' || !('ref' in n.target) || !aims.has(keyOf(n.target.ref))))
						add(`quest_${as}`, n.target, ['item'], { condition: n.listed ? { kind: 'listed' } : null });
			for (const target of e.speakers ?? []) add('speaker', target, ['character', 'item']);
			for (const { target } of e.completionRequires ?? []) add('completion', target, ['quest']);
			if (e.guideSteps)
				claimed(e.guideSteps, (stages) => stages.flatMap((s) => s.quests), (t, state) => add('guide_step', t, ['quest'], { state }));
			if (e.recipeUnlocks)
				claimed(e.recipeUnlocks, (all) => all.map((u) => u.item), (t, state) => add('recipe_unlock', t, ['item'], { state }));
			if (e.specialActivity)
				claimed(e.specialActivity, (v) => [v.festival], (t, state) => add('festival_quest', t, ['progression'], { state }));
			for (const { kind, target } of e.relations ?? [])
				add(kind === 'unknown' ? 'unknown_relation' : kind, target, ['quest']);
		} else if (e.type === 'item') {
			for (const { goal, slots } of e.needs ?? [])
				for (const [target] of named(slots)) add(goal === 'repair_storm_damage' ? 'repair' : 'care', target, ['item']);
			for (const links of e.moreUses ?? [])
				claimed(links, (all) => all.map((l) => (l.kind === 'unlocks' ? l.target : null)), (t, state) => add('unlock', t, ['item'], { state }));
			for (const o of e.systems?.offering ?? [])
				claimed(o.recipients, (v) => v.recipients, (t, state) => add('offering', t, ['character'], { state }));
			for (const { materials } of e.systems?.building ?? [])
				if (materials?.value)
					for (const [target, condition] of named(materials.value.flat())) add('building', target, ['item'], { state: materials.state, condition });
			for (const { first, dyeing } of e.systems?.dye ?? []) {
				if (first) claimed(first, (dye) => [dye], (t, state) => add('default_dye', t, ['item'], { state }));
				claimed(dyeing, (v) => v.parts.map((p) => p.first), (t, state) => add('default_dye', t, ['item'], { state }));
			}
			for (const h of e.systems?.harvestSource ?? [])
				claimed(h.tool, (tool) => [tool, ...(h.steps ?? []).map((s) => s.step)], (t, state) => add('harvest', t, ['item'], { state }));
			for (const slot of e.sell.flat()) if (slot.kind === 'target' && !slot.conditional) add('sale', slot.target, ['item']);
		} else if (e.type === 'recipe') {
			for (const [target, condition] of named(e.options.flatMap((o) => o.costs))) add('recipe', target, ['item'], { condition });
		} else if (e.type === 'tournament') {
			claimed(e.rewards, (places) => places.flatMap((p) => p.rewards ?? []).map((slot) => (slot.kind === 'target' ? slot.target : null)), (t, state) =>
				add('tournament', t, ['item'], { state })
			);
		} else if (e.type === 'shared_goal' || e.type === 'bounty') {
			const direct = (slots: (Slot | null)[]) => slots.map((slot) => (slot?.kind === 'target' && !slot.conditional ? slot.target : null));
			if (e.type === 'shared_goal')
				claimed(e.contribution, (c) => direct([c.condition, c.second]), (t, state) => add('goal_contribution', t, ['item'], { state }));
			claimed(e.rewards, direct, (t, state) => add('goal_reward', t, ['item'], { state }));
		} else if (e.type === 'collection') {
			const listPosition = collections++;
			for (const target of e.items ?? []) add('collection', target, ['item'], { listPosition });
			for (const { target } of e.rewards ?? []) add('collection_reward', target, ['item'], { listPosition });
		} else if (e.type === 'guild_role') {
			const listPosition = roles++;
			if (e.items) claimed(e.items, (v) => v.items, (t, state) => add('guild_role', t, ['item'], { state, listPosition }));
		}
	}
	return rows;
}
