import { FACT_FIELDS, type FactField, type FactState, type SourceField, type SourceRef, type TextRef } from '../../contracts/articles.ts';
import type { Acquisition, Objective, ProgressionLevel, Quantity, Slot, Target, WebEntity, WebShop } from '../../contracts/web.ts';

/** What the release of a page says about one field of one record. */
export type Fact = { state: FactState; value: FactValue | null };
export type FactValue =
	| { kind: 'targets'; rows: { target: Target; quantity: Quantity | null }[] }
	| { kind: 'objectives'; rows: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers'>[] }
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
			const rows = record.objectives.map(({ target, targetTags, quantity, things, numbers }) => ({ target, targetTags, quantity, things, numbers }));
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

/**
 * A fact in one spelling, to see later whether it is still the same. The numbers of labels change with every
 * release, so their English words stand for them. The items that meet a condition are left out if it is described:
 * a new item is no other condition. null: it cannot be compared, because a label has none.
 */
export function fingerprintOf(fact: SourceFact, words: LabelWords): string | null {
	let comparable = true;
	const spell = (value: unknown, key = ''): unknown => {
		if (key === 'label' && typeof value === 'number') {
			const word = words.get(value);
			if (word === undefined) comparable = false;
			return word;
		}
		if (Array.isArray(value)) {
			const spelled = value.map((v) => spell(v));
			return key === 'set' || key === 'stock' ? spelled.map((v) => JSON.stringify(v)).sort() : spelled;
		}
		if (typeof value !== 'object' || value === null) return value;
		const described = 'tags' in value && value.tags !== null;
		const fields = Object.entries(value).filter(([k]) => k !== 'matches' || !described);
		return Object.fromEntries(fields.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, spell(v, k)]));
	};
	const text = JSON.stringify(spell(fact));
	return comparable ? text : null;
}

export const factKey = ({ about, field }: SourceRef) => `${field}|${about.id}`;
