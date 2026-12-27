import type { Objective, ObjectiveNumber, ObjectiveThing, Quantity, Slot, Target } from './contracts/web.ts';
import type { Messages } from './messages.ts';

export function quantityText(quantity: Quantity, m: Messages): string {
	return quantity.state === 'given' ? `×${quantity.value}` : m.quantityUnknown;
}

/**
 * Splits words at their numbers. `grouped`: how a large number is written in this language; null for
 * everything else. Never for numbers that are an ID or belong to a text of the game.
 */
export function groupDigits(text: string, language: string): { text: string; grouped: string | null }[] {
	const format = new Intl.NumberFormat(language, { maximumFractionDigits: 20, numberingSystem: 'latn' });
	return text
		.split(/(\d{4,}(?:\.\d+)?)/)
		.filter((part) => part !== '')
		.map((part) => {
			const grouped = /^\d{4}/.test(part) && Number.isSafeInteger(Math.trunc(Number(part))) ? format.format(Number(part)) : part;
			return { text: part, grouped: grouped === part ? null : grouped };
		});
}

/** The goal is anything that meets the condition: no thing is named, and the condition is stated. */
export const aimsAtCondition = (o: Pick<Objective, 'target' | 'targetTags'>) =>
	o.target.state === 'not_given' && (o.targetTags ?? []).length > 0;

/** Neither what nor how many: one phrase says both. */
export const aimUnknown = (o: Pick<Objective, 'target' | 'targetTags' | 'quantity'>) =>
	o.target.state === 'not_given' && !aimsAtCondition(o) && o.quantity.state === 'not_given';

/**
 * Entries that would read word for word the same, because nothing says what they lead to, as one
 * entry with their number. An entry that leads somewhere always stands alone, with or without a name.
 */
export function joinNameless<Key extends string, Row extends Record<Key, Target>>(
	rows: Row[],
	key: Key,
	isKnown: (target: Target) => boolean
): { row: Row; count: number }[] {
	const joined = new Map<string, { row: Row; count: number }>();
	rows.forEach((row, i) => {
		const same = !isKnown(row[key]) ? JSON.stringify({ ...row, [key]: row[key].state }) : String(i);
		const found = joined.get(same);
		if (found) found.count++;
		else joined.set(same, { row, count: 1 });
	});
	return [...joined.values()];
}

/** A number without a known unit is shown bare and with the words that say so. Its line has a title already. */
export const numberText = ({ slot, quantity, unit }: ObjectiveNumber, m: Messages): string => {
	if (quantity.state !== 'given') return m.unknown;
	// Persons are counted, not multiplied.
	if (slot === 'players') return String(quantity.value);
	return unit === 'unknown' ? `${quantity.value} (${m.unitUnknown})` : quantityText(quantity, m);
};

/** Neither a target nor a number of it is stated, but other values are: then only those say something. */
export const onlyValues = (o: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers'>) =>
	o.target.state === 'not_given' &&
	!aimsAtCondition(o) &&
	o.quantity.state === 'not_given' &&
	(o.things ?? []).length + (o.numbers ?? []).length > 0;

/** Kinds whose own values the export looks for. */
const WITH_VALUES: readonly Objective['kind'][] = [
	'serenade',
	'statistic',
	'take_photo',
	'give_offering',
	'event',
	'interact',
	'contribute',
	'dye',
	'minigame',
	'special_condition'
];
/** The export looked for values and proved none. Not the same as: there are none. */
export const nothingProven = (o: Pick<Objective, 'kind' | 'things' | 'numbers'>) =>
	WITH_VALUES.includes(o.kind) && o.things?.length === 0 && o.numbers?.length === 0;

/** How often the same entry stands before this one in its list. */
export const timesBefore = (slots: Slot[], i: number) => {
	const same = JSON.stringify(slots[i]);
	return slots.slice(0, i).filter((s) => JSON.stringify(s) === same).length;
};
export const listsTwice = (slots: Slot[]) => slots.some((_, i) => timesBefore(slots, i) > 0);

/** `number`: of a list on its page. Only the `first` entry with it shows its things; the others refer to that one. */
export type ListMark = { number: number; first: boolean };
/** Long lists of things that stand for several entries of a page, for each entry. null: nothing repeats. */
export function listMarks(entries: Slot[][]): (ListMark | null)[][] {
	const keyOf = (slot: Slot) => {
		const things = slot.kind === 'condition' ? slot.matches : slot.kind === 'choice' ? slot.items : null;
		return things && things.length > 1 ? JSON.stringify(things) : null;
	};
	const uses = Map.groupBy(entries.flat().map(keyOf), (key) => key);
	const numbers = new Map<string, number>();
	return entries.map((slots) =>
		slots.map((slot) => {
			const key = keyOf(slot);
			if (key === null || uses.get(key)!.length < 2) return null;
			const first = !numbers.has(key);
			if (first) numbers.set(key, numbers.size + 1);
			return { number: numbers.get(key)!, first };
		})
	);
}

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
