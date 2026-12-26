import { ACQUISITION_METHODS, CLASSIFICATION_KINDS, type AcquisitionMethod } from './contracts/web.ts';

/** What a reader searches for. It is all in the address, so a result can be shared and reopened. */
export type Conditions = {
	text: string;
	/** `<kind>:<name>`, at most one of each kind. They all have to apply. */
	categories: string[];
	method: AcquisitionMethod | null;
};
export type ReadConditions = Conditions & {
	/** Too long to search for. `text` has only its beginning, to be shown in the field. */
	tooLong: boolean;
	/** Part of the address says nothing this site knows and was left out. */
	ignored: boolean;
};

/** In characters as people count them, about as long as the longest name. */
export const MAX_TEXT = 100;
const MAX_CATEGORY = 200;

const kindOf = (category: string) => category.slice(0, category.indexOf(':'));

/** One category of each kind: a later one takes the place of an earlier one. */
export function oneOfEachKind(categories: string[]): string[] {
	return [...new Map(categories.map((c) => [kindOf(c), c])).values()];
}

/** Accepts any address. An empty value is what an untouched field of the form sends. */
export function readConditions(params: URLSearchParams): ReadConditions {
	const written = (params.get('q') ?? '').replace(/\p{Cc}/gu, ' ').trim();
	const characters = [...written.slice(0, 4 * MAX_TEXT)];
	const tooLong = characters.length > MAX_TEXT || written.length > 4 * MAX_TEXT;
	const named = params.getAll('category').filter((c) => c !== '');
	const categories = named.filter(
		(c) => c.length <= MAX_CATEGORY && (CLASSIFICATION_KINDS as readonly string[]).includes(kindOf(c))
	);
	const wanted = params.get('method') || null;
	const method = ACQUISITION_METHODS.find((known) => known === wanted) ?? null;
	return {
		text: characters.slice(0, MAX_TEXT).join(''),
		categories: oneOfEachKind(categories),
		method,
		tooLong,
		ignored: categories.length < named.length || method !== wanted
	};
}

/** The one spelling of the conditions in an address, with `?`, or nothing. */
export function searchQuery({ text, categories, method }: Conditions, page = 1): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	for (const category of categories) params.append('category', category);
	if (method) params.set('method', method);
	if (page > 1) params.set('page', String(page));
	const query = params.toString();
	return query && `?${query}`;
}
