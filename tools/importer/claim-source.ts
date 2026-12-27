/** What the records of a product export have in common wherever a value has a state. PRIVATE like `source.ts`. */
import { CLAIM_STATES, EMPTY_CLAIM_STATES } from '../../src/lib/contracts/systems.ts';
import { LABEL_GAPS, TAG_ROLES } from '../../src/lib/contracts/web.ts';
import { id, key, list, nullable, object, oneOf, optional, type Decoder } from './decode.ts';

/**
 * A value with its state. `not_recorded` is not among the states: it holds the package. The fields
 * of the value are all null when there is none; `systems.ts` checks that.
 */
export const claimed = <S extends Record<string, Decoder<unknown>>>(shape: S) =>
	object({
		state: oneOf([...CLAIM_STATES, ...EMPTY_CLAIM_STATES]),
		reasons: list(key),
		/** Whether the original value was understood. For display there is `reference_state`. */
		references: oneOf(['resolved', 'unresolved', 'not_applicable']),
		...shape
	});

export const referenceState = oneOf(['resolved', 'unavailable', 'unresolved']);
export const itemRef = object({ item_id: nullable(id), reference_state: referenceState });
const tagState = oneOf(['resolved', ...LABEL_GAPS]);
export const tag = {
	reference_state: tagState,
	tag: nullable(key),
	/** Which tag it is, if it has no text. Absent in older exports. */
	target_ref: optional(object({ dataset: key, id: key }))
};
export const thing = {
	item_id: nullable(id),
	reference_state: nullable(referenceState),
	choice: nullable(list(itemRef)),
	tag_refs: list(object({ role: oneOf(TAG_ROLES), ...tag }))
};
