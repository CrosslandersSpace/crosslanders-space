import type { Objective, ObjectiveNumber, ObjectiveThing, Quantity, Slot } from './contracts/web.ts';
import type { Messages } from './messages.ts';

export function quantityText(quantity: Quantity, m: Messages): string {
	return quantity.state === 'given' ? `×${quantity.value}` : m.quantityUnknown;
}

/** The goal is anything that meets the condition: no thing is named, and the condition is stated. */
export const aimsAtCondition = (o: Pick<Objective, 'target' | 'targetTags'>) =>
	o.target.state === 'not_given' && (o.targetTags ?? []).length > 0;

/** A number without a known unit is shown bare and with the words that say so. Its line has a title already. */
export const numberText = ({ quantity, unit }: ObjectiveNumber, m: Messages): string =>
	unit === 'unknown' && quantity.state === 'given'
		? `${quantity.value} (${m.unitUnknown})`
		: quantity.state === 'given'
			? quantityText(quantity, m)
			: m.unknown;

/** Neither a target nor a number of it is stated, but other values are: then only those say something. */
export const onlyValues = (o: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers'>) =>
	o.target.state === 'not_given' &&
	!aimsAtCondition(o) &&
	o.quantity.state === 'not_given' &&
	(o.things ?? []).length + (o.numbers ?? []).length > 0;

/** Kinds whose own values the export looks for. */
const WITH_VALUES: readonly Objective['kind'][] = ['serenade', 'statistic', 'take_photo', 'give_offering', 'event'];
/** The export looked for values and proved none. Not the same as: there are none. */
export const nothingProven = (o: Pick<Objective, 'kind' | 'things' | 'numbers'>) =>
	WITH_VALUES.includes(o.kind) && o.things?.length === 0 && o.numbers?.length === 0;

export type ObjectiveLine =
	| { slot: ObjectiveThing['slot']; relation: ObjectiveThing['relation']; things: ObjectiveThing[] }
	| { slot: ObjectiveNumber['slot']; number: ObjectiveNumber };
/**
 * The values of an objective: first those of the objective itself, then each subject of a photo.
 * Alternatives and tags with one role share a line; several plain things never do, as nothing says
 * how they combine.
 */
export function objectiveLines({
	things,
	numbers
}: Pick<Objective, 'things' | 'numbers'>): { subject: number | null; lines: ObjectiveLine[] }[] {
	const all = [...(things ?? []), ...(numbers ?? [])];
	const subjects = [...new Set(all.map((v) => v.subject))].sort((a, b) => (a ?? -1) - (b ?? -1));
	return subjects.map((subject) => {
		const lines: ObjectiveLine[] = [];
		for (const thing of (things ?? []).filter((t) => t.subject === subject)) {
			const { slot, relation } = thing;
			const line = lines.find((l) => 'things' in l && l.slot === slot && l.relation === relation && relation !== 'is');
			if (line && 'things' in line) line.things.push(thing);
			else lines.push({ slot, relation, things: [thing] });
		}
		for (const number of (numbers ?? []).filter((n) => n.subject === subject)) lines.push({ slot: number.slot, number });
		return { subject, lines };
	});
}

/** The words for a slot that has no single target. */
export function slotText(slot: Exclude<Slot, { kind: 'target' }>, m: Messages): string {
	return slot.kind === 'choice' ? (slot.items ? m.choiceOf : m.choice)(slot.options) : m.condition;
}
