import { FACT_FIELDS, type FactField, type FactState, type SourceField, type SourceRef, type TextRef } from '../../contracts/articles.ts';
import type { Acquisition, Objective, ProgressionLevel, Quantity, Slot, Target, WebEntity, WebShop } from '../../contracts/web.ts';

/** What the release of a page says about one field of one record. */
export type Fact = { state: FactState; value: FactValue | null };
export type FactValue =
	| { kind: 'targets'; rows: { target: Target; quantity: Quantity | null }[] }
	| { kind: 'objectives'; rows: Pick<Objective, 'kind' | 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers' | 'required'>[] }
	/** Alternatives. */
	| { kind: 'options'; options: Slot[][] };

const NOTHING: Fact = { state: 'not_given', value: null };
const listed = <Row>(rows: Row[], value: FactValue): Fact => (rows.length > 0 ? { state: 'given', value } : NOTHING);

export function factOf(record: WebEntity, field: FactField): Fact {
	if (record.type === 'quest') {
		if (field === 'quest.giver')
			return record.giver.state === 'not_given'
				? NOTHING
				: record.giver.state === 'resolved'
					? { state: 'given', value: { kind: 'targets', rows: [{ target: record.giver, quantity: null }] } }
					: { state: 'unknown', value: null };
		// Without the field nobody can say whether something is stated.
		if (field === 'quest.accept_condition') return { state: record.acceptCondition === 'not_given' ? 'unknown' : record.acceptCondition, value: null };
		if (field === 'quest.completion_requires') {
			const rows = (record.completionRequires ?? []).filter((r) => !r.conditional).map(({ target, quantity }) => ({ target, quantity }));
			// A list that leaves out a condition would look complete.
			if (rows.length < (record.completionRequires ?? []).length) return { state: 'not_read', value: null };
			return listed(rows, { kind: 'targets', rows });
		}
		if (field === 'quest.objectives') {
			const rows = record.objectives.map(({ kind, target, targetTags, quantity, things, numbers, required }) => ({
				kind, target, targetTags, quantity, things, numbers, ...(required ? { required } : {})
			}));
			return listed(rows, { kind: 'objectives', rows });
		}
	}
	if (record.type === 'recipe' && field === 'recipe.materials') {
		const options = record.options.map((o) => o.costs);
		return listed(options.flat(), { kind: 'options', options });
	}
	return NOTHING;
}

/** What words can be written from, also where no block shows it. */
export type SourceFact = {
	state: FactState;
	value:
		| FactValue
		/** In no order: that of an export says nothing. */
		| { kind: 'ways'; set: Acquisition[] }
		| { kind: 'shops'; set: Pick<WebShop, 'currencies' | 'stock'>[] }
		| { kind: 'rewards'; set: Slot[][] }
		| { kind: 'levels'; rows: Pick<ProgressionLevel, 'level' | 'rewards' | 'unlocks'>[] }
		| null;
};
const isShown = (field: SourceField): field is FactField => Object.hasOwn(FACT_FIELDS, field);
const setOf = <Row>(set: Row[], value: SourceFact['value']): SourceFact => (set.length > 0 ? { state: 'given', value } : NOTHING);

/** `shops`: those of the record, if it is a merchant. */
export function sourceFactOf(record: WebEntity, field: SourceField, shops: WebShop[]): SourceFact {
	if (isShown(field)) return factOf(record, field);
	if (record.type === 'item') {
		const set = field === 'item.prices' ? record.acquisition.filter((a) => a.method === 'buy') : record.acquisition;
		return setOf(set, { kind: 'ways', set });
	}
	if (record.type === 'character') {
		const set = shops.map(({ currencies, stock }) => ({ currencies, stock }));
		return setOf(set, { kind: 'shops', set });
	}
	if (record.type === 'quest') return setOf(record.rewards.flat(), { kind: 'rewards', set: record.rewards });
	if (record.type === 'progression') {
		const rows = record.levels.map(({ level, rewards, unlocks }) => ({ level, rewards, unlocks }));
		return setOf(rows.flatMap((r) => [...(r.rewards ?? []), ...r.unlocks]), { kind: 'levels', rows });
	}
	return NOTHING;
}

/**
 * The texts of an export by their key, each as a digest. null: there is no such text, or it is
 * withheld. Only the tools have this: a release on the site has no keys.
 */
export type GameTexts = (text: TextRef) => Promise<string | null>;

/** The English word of each label, by its number in one release. */
export type LabelWords = ReadonlyMap<number, string>;

/** Stands for a label without an English word. Never the same as anything, itself included. */
const WORDLESS = { wordless: true };
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWordless = (value: unknown) => isRecord(value) && value.wordless === true;

/**
 * The numbers of labels change with every release, so their English words stand for them. The items that meet a
 * condition are left out if it is described: a new item is no other condition. So is the number of a label that has
 * no name in any language: nothing in two releases says whether it is the same one.
 */
function spell(value: unknown, wordOf: (label: number) => string | undefined, key = ''): unknown {
	if (key === 'label' && typeof value === 'number') return wordOf(value) ?? WORDLESS;
	if (Array.isArray(value)) {
		const spelled = value.map((v) => spell(v, wordOf));
		return isSet(key) ? spelled.map((v) => JSON.stringify(v)).sort() : spelled;
	}
	if (!isRecord(value)) return value;
	const fields = Object.entries(value).filter(([k]) => !(k === 'matches' && isDescribed(value)) && !(k === 'label' && value.state === 'no_text'));
	return Object.fromEntries(fields.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, spell(v, wordOf, k)]));
}
/** Lists in no order. Each of their entries is spelled as a text of its own. */
const isSet = (key: string) => key === 'set' || key === 'stock';
/** Lists that have what is proven so far, and say of nothing that it is not there. In no order either. */
const isOpen = (key: string) => key === 'things' || key === 'numbers';
const isDescribed = (value: Record<string, unknown>) => Array.isArray(value.tags);

/** A fact in one spelling, to see later whether it is still the same. null: it cannot be compared, because a label has no English word. */
export function fingerprintOf(fact: SourceFact, words: LabelWords): string | null {
	let comparable = true;
	const spelled = spell(fact, (label) => {
		const word = words.get(label);
		comparable &&= word !== undefined;
		return word;
	});
	return comparable ? JSON.stringify(spelled) : null;
}

/** Places in a fact, by the names of its fields. */
export type Difference = { changed: string[]; added: string[] };

/** What stands where a release does not say something. */
const GAPS: unknown[] = ['not_given', 'unknown', 'not_read', 'unresolved', 'unavailable', 'not_shown'];
const isGap = (value: unknown, key: string) =>
	isOpen(key) && Array.isArray(value) ? value.length === 0 : value == null || (key !== 'label' && GAPS.includes(value));

/**
 * How a fact differs from its fingerprint. `added`: it says something now of which it said nothing, for example in a
 * field that did not exist then. Everything else is `changed`.
 */
export function differenceOf(seen: string, fact: SourceFact, words: LabelWords): Difference {
	let was: unknown;
	try {
		was = JSON.parse(seen);
	} catch {
		// Not compared below: it is no fingerprint.
	}
	// Words that rest on a fact without a value rest on the gap itself: with a value they no longer hold.
	if (!isRecord(was) || was.state !== fact.state) return { changed: ['state'], added: [] };
	return compare(was.value, spell(fact.value, (label) => words.get(label)), 'value', '');
}
function compare(was: unknown, now: unknown, at: string, key: string): Difference {
	const changed = { changed: [at], added: [] };
	if (isGap(was, key)) return { changed: [], added: isGap(now, key) ? [] : [at] };
	if (isWordless(was) || isWordless(now)) return changed;
	if (Array.isArray(was) && Array.isArray(now)) {
		if (isSet(key)) return compareSets(was.map(entryOf), now.map(entryOf), at, false);
		if (isOpen(key)) return compareSets(was, now, at, true);
		if (was.length !== now.length) return changed;
		return join(was.map((v, i) => compare(v, now[i], `${at}.${i}`, '')));
	}
	if (isRecord(was) && isRecord(now)) {
		const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])];
		return join(
			keys
				// These items stood for a condition that was not described yet.
				.filter((k) => k !== 'matches' || isDescribed(was) || !isDescribed(now))
				// Kept later than the rest of an objective. Every export had it, so it is no news.
				.filter((k) => k !== 'kind' || Object.hasOwn(was, k))
				.map((k) => compare(was[k], now[k], `${at}.${k}`, k))
		);
	}
	return was === now ? { changed: [], added: [] } : changed;
}
const entryOf = (spelled: unknown): unknown => JSON.parse(String(spelled));
const join = (all: Difference[]): Difference => ({ changed: all.flatMap((d) => d.changed), added: all.flatMap((d) => d.added) });

/** Each of the old ones needs one of its own that says the same or more. `open`: others beside them are new information. */
function compareSets(was: unknown[], now: unknown[], at: string, open: boolean): Difference {
	const changed = { changed: [at], added: [] };
	if (open ? was.length > now.length : was.length !== now.length) return changed;
	const found = was.map((v) => now.map((n) => compare(v, n, at, '')));
	/** By the one of now: the one of then that it stands for. */
	const taken = new Map<number, number>();
	const place = (i: number, tried: Set<number>): boolean =>
		// The ones that are the same come first, so that nothing is called new that is not.
		found[i]!
			.map((d, n) => ({ d, n }))
			.filter(({ d }) => d.changed.length === 0)
			.sort((a, b) => a.d.added.length - b.d.added.length)
			.some(({ n }) => {
				if (tried.has(n)) return false;
				tried.add(n);
				const other = taken.get(n);
				if (other !== undefined && !place(other, tried)) return false;
				taken.set(n, i);
				return true;
			});
	if (!was.every((_, i) => place(i, new Set()))) return changed;
	const more = now.length > was.length ? [at] : [];
	return { changed: [], added: [...new Set([...[...taken].flatMap(([n, i]) => found[i]![n]!.added), ...more])] };
}

export const factKey = ({ about, field }: SourceRef) => `${field}|${about.id}`;
