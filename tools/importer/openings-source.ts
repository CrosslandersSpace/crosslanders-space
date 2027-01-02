/** What is closed and what opens it, in a product export. PRIVATE like `source.ts`. */
import { FEATURE_USES, GATED, OPENED_KINDS } from '../../src/lib/contracts/openings.ts';
import { claimed, itemRef, referenceState } from './claim-source.ts';
import { count, id, int, key, list, nullable, object, oneOf, optional, type Decoded } from './decode.ts';

const PROVEN = ['confirmed_source', 'candidate'] as const;
const BASES = ['condition_of_the_unlock', 'listed_by_a_step'] as const;
const nameRef = nullable(object({ dataset: oneOf(['features']), id: key, field: oneOf(['name']) }));
const feature = object({
	key,
	name_ref: nameRef,
	opens: nullable(
		list(
			object({
				kind: oneOf(OPENED_KINDS),
				count,
				station: optional(itemRef),
				recipe_refs: optional(list(object({ recipe_id: nullable(id), reference_state: referenceState }))),
				recipes_state: optional(oneOf(PROVEN))
			})
		)
	),
	use: nullable(oneOf(FEATURE_USES))
});
/** null: it is an item like any other. */
export const levelFeature = optional(nullable(feature));

export const questUnlocks = {
	unlocks: optional(
		nullable(
			claimed({
				entries: nullable(
					list(object({ item_id: nullable(id), reference_state: referenceState, basis: oneOf(BASES), stage: nullable(count), feature: nullable(feature) }))
				)
			})
		)
	)
};

const opener = object({
	kind: oneOf(['progression_level', 'quest']),
	reference_state: referenceState,
	state: oneOf(PROVEN),
	progression_id: optional(nullable(id)),
	level: optional(count),
	quest_id: optional(nullable(id)),
	stage: optional(nullable(count)),
	basis: optional(oneOf(BASES))
});
export const openedBy = {
	opened_by: optional(
		list(
			object({
				what: oneOf(GATED),
				state: oneOf(PROVEN),
				reasons: list(key),
				/** A number that nobody can explain. It is only read. */
				option: optional(int),
				feature: optional(object({ key, name_ref: nameRef })),
				item_ref: optional(itemRef),
				by: list(opener)
			})
		)
	)
};

export type FeatureSource = Decoded<typeof feature>;
export type QuestUnlocksSource = NonNullable<Decoded<typeof questUnlocks.unlocks>>;
export type OpenedBySource = NonNullable<Decoded<typeof openedBy.opened_by>>;
