import { NAMED_AS, type EntityRef, type NamedItem, type Objective, type ObjectiveNumber, type ObjectiveThing, type Quantity, type Slot, type Target, type WebShop } from './contracts/web.ts';
import { spoken } from './hints.ts';
import type { Messages } from './messages.ts';
import type { PageContext } from './page-context.ts';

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
export const aimUnknown = (o: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'required'>) =>
	o.target.state === 'not_given' && !aimsAtCondition(o) && o.quantity.state === 'not_given' && !o.required;

/**
 * Entries that would read word for word the same, as one entry. `count`: how many lead to the same thing, or to
 * nothing that is named. `twins`: things with one name that differ in nothing else here, the one of `row` first;
 * empty if there is only one. What is named comes first. `nameOf` null: the site has no words for it.
 */
export type JoinedRow<Row> = { row: Row; count: number; twins: { target: ResolvedTarget; count: number }[] };
type ResolvedTarget = Extract<Target, { state: 'resolved' }>;
export function joinRows<Key extends string, Row extends Record<Key, Target>>(
	rows: Row[],
	key: Key,
	nameOf: (target: Target) => string | null
): JoinedRow<Row>[] {
	const lines = Map.groupBy(rows, (row) => {
		const name = nameOf(row[key]);
		return JSON.stringify([name, { ...row, [key]: name === null ? row[key].state : null }]);
	});
	const joined = [...lines.values()].map((same) => {
		const things = Map.groupBy(
			same.map((row): Target => row[key]).filter((t) => t.state === 'resolved' && nameOf(t) !== null) as ResolvedTarget[],
			(t) => `${t.ref.type}|${t.ref.id}`
		);
		const twins = things.size > 1 ? [...things.values()].map((all) => ({ target: all[0]!, count: all.length })) : [];
		return { row: same[0]!, count: twins.length > 0 ? 1 : same.length, twins };
	});
	const isNamed = ({ row }: { row: Row }) => nameOf(row[key]) !== null;
	return [...joined.filter(isNamed), ...joined.filter((j) => !isNamed(j))];
}

/** Lists that say the same, each once with how often it is there. */
export function countSame<T>(all: T[]): { one: T; count: number }[] {
	return [...Map.groupBy(all, (one) => JSON.stringify(one)).values()].map((same) => ({ one: same[0]!, count: same.length }));
}

/** Shops that a reader cannot tell apart, as one with the places of all of them: the same name, or a merchant who is not known, and exactly the same offers. The order stays. */
export function joinShops<Shop extends WebShop & { position: number }>(shops: Shop[], nameOf: (ref: EntityRef) => string | null = () => null): { shop: Shop; places: number[] }[] {
	const cards = Map.groupBy(shops, (shop) => {
		const { position, merchant, name, currencies, stock } = shop;
		// `option` only numbers the offers of the whole release.
		const offers = stock.map(({ target, quantity, costs }) => [target, quantity, costs]);
		const who = merchant.state === 'resolved' ? nameOf(merchant.ref) : null;
		return merchant.state === 'resolved' && who === null ? String(position) : JSON.stringify([merchant.state, who, name, currencies, offers]);
	});
	return [...cards.values()].map((same) => ({ shop: same[0]!, places: same.map((s) => s.position) }));
}

/** A number without a known unit is shown bare and with the words that say so. Its line has a title already. */
export const numberText = ({ slot, quantity, unit }: ObjectiveNumber, m: Messages): string => {
	if (quantity.state !== 'given') return m.unknown;
	// Persons are counted, not multiplied.
	if (slot === 'players') return String(quantity.value);
	return unit === 'unknown' ? `${quantity.value} (${m.unitUnknown})` : quantityText(quantity, m);
};

const hasCounterpart = (o: Pick<Objective, 'named'>) => (o.named ?? []).some((n) => n.as === 'counterpart');
/** What the settings of an objective name beside what its other lines have already, by how they name it. */
export function namedLines(o: Pick<Objective, 'things' | 'named'> & Partial<Pick<Objective, 'target'>>): { as: NamedItem['as']; items: NamedItem[] }[] {
	const said = new Set([o.target, ...(o.things ?? []).map((t) => ('target' in t ? t.target : null))].flatMap((t) => (t && 'ref' in t ? JSON.stringify(t.ref) : [])));
	// That it may be handed out is not said by naming it.
	const left = (o.named ?? []).filter((n) => n.as === 'handed_out' || n.target.state !== 'resolved' || !said.has(JSON.stringify(n.target.ref)));
	return NAMED_AS.flatMap((as) => {
		const items = left.filter((n) => n.as === as);
		return items.length > 0 ? [{ as, items }] : [];
	});
}

/** Neither a target nor a number of it is stated, but other values are: then only those say something. */
export const onlyValues = (o: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers' | 'named'>) =>
	o.target.state === 'not_given' &&
	!aimsAtCondition(o) &&
	o.quantity.state === 'not_given' &&
	((o.things ?? []).length + (o.numbers ?? []).length > 0 || hasCounterpart(o));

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
export const nothingProven = (o: Pick<Objective, 'kind' | 'things' | 'numbers' | 'named'>) =>
	WITH_VALUES.includes(o.kind) && o.things?.length === 0 && o.numbers?.length === 0 && !hasCounterpart(o);

/** How often the same entry stands before this one in its list. */
export const timesBefore = (slots: Slot[], i: number) => {
	const same = JSON.stringify(slots[i]);
	return slots.slice(0, i).filter((s) => JSON.stringify(s) === same).length;
};
/**
 * What a quest gives, without what its recipes say: the game files name a thing and the recipe of it as two rewards,
 * and both lead to the thing. The recipe has its own place on the page.
 */
export const withoutRecipes = (rewards: Slot[][], recipes: Target[]) => {
	const keys = new Set(recipes.flatMap((t) => (t.state === 'resolved' ? [`${t.ref.type}|${t.ref.id}`] : [])));
	return rewards.map((slots) =>
		slots.filter((s, i) => !(timesBefore(slots, i) === 1 && s.kind === 'target' && s.target.state === 'resolved' && keys.has(`${s.target.ref.type}|${s.target.ref.id}`)))
	);
};
/** Each entry once, for a tile. */
export const once = (slots: Slot[]) => slots.filter((_, i) => timesBefore(slots, i) === 0);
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

/** The names of what a condition asks for, if they are few and all of it has names. null: only that there is a condition can be said. */
export function conditionWords(slot: Slot, { labelOf, m }: Pick<PageContext, 'labelOf' | 'm'>): string | null {
	if (slot.kind !== 'condition' || !slot.tags?.length || new Set(slot.tags.map((t) => t.role)).size > 1 || slot.tags[0]!.role === 'no') return null;
	const words = slot.tags.map(labelOf).map((w) => ('text' in w && !w.nameless ? spoken(w) : null));
	const named = [...new Set(words)];
	if (named.length > 2 || named.includes(null)) return null;
	const [first, second] = named as string[];
	return second === undefined ? first! : slot.tags[0]!.role === 'any' ? `${first} / ${second}` : m.screen.that(first!, second);
}
/** What a group is, in a word beside a picture of one of it. What it leaves out stands with all of its things. */
export function groupWords(slot: Exclude<Slot, { kind: 'target' }>, { labelOf, m }: Pick<PageContext, 'labelOf' | 'm'>): string {
	if (slot.kind === 'choice') return slotText(slot, m);
	const words = (slot.tags ?? []).filter((t) => t.role !== 'no').map(labelOf).flatMap((w) => ('text' in w && !w.nameless ? [spoken(w)] : []));
	return words.length > 0 ? [...new Set(words)].join(m.places.merchants.and) : m.condition;
}
