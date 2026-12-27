import type { FactField, FactRef, FactState } from '../../contracts/articles.ts';
import type { Objective, Quantity, Slot, Target, WebEntity } from '../../contracts/web.ts';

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
		if (field === 'quest.accept_condition') return { state: record.acceptCondition, value: null };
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

const sorted = (value: unknown): unknown =>
	Array.isArray(value)
		? value.map(sorted)
		: typeof value === 'object' && value !== null
			? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]))
			: value;

/**
 * A fact in one spelling, to see later whether it is still the same. null: it cannot be compared, because it
 * names a label, and the numbers of labels change with every release.
 */
export function fingerprintOf(fact: Fact): string | null {
	const text = JSON.stringify(sorted(fact));
	return text.includes('"label":') ? null : text;
}

export const factKey = ({ about, field }: FactRef) => `${field}|${about.id}`;
