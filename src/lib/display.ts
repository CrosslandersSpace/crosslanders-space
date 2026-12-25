import type { Quantity, Slot } from './contracts/web.ts';
import type { Messages } from './messages.ts';

export function quantityText(quantity: Quantity, m: Messages): string {
	return quantity.state === 'given' ? `×${quantity.value}` : m.quantityUnknown;
}

/** The words for a slot that has no single target. */
export function slotText(slot: Exclude<Slot, { kind: 'target' }>, m: Messages): string {
	return slot.kind === 'choice' ? (slot.items ? m.choiceOf : m.choice)(slot.options) : m.condition;
}
