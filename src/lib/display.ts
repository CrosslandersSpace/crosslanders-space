import type { Objective, Quantity, Slot } from './contracts/web.ts';
import type { Messages } from './messages.ts';

export function quantityText(quantity: Quantity, m: Messages): string {
	return quantity.state === 'given' ? `×${quantity.value}` : m.quantityUnknown;
}

/** The goal is anything that meets the condition: no thing is named, and the condition is stated. */
export const aimsAtCondition = (o: Pick<Objective, 'target' | 'targetTags'>) =>
	o.target.state === 'not_given' && (o.targetTags ?? []).length > 0;

/** The words for a slot that has no single target. */
export function slotText(slot: Exclude<Slot, { kind: 'target' }>, m: Messages): string {
	return slot.kind === 'choice' ? (slot.items ? m.choiceOf : m.choice)(slot.options) : m.condition;
}
