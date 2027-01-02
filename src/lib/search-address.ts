import { COLOURS, type Colour } from './colours.ts';
import { SURFACES, type Surface } from './contracts/systems.ts';
import { ACQUISITION_METHODS, CLASSIFICATION_KINDS, ITEM_KINDS, USES, type AcquisitionMethod, type EntityType, type ItemKind, type ItemUse } from './contracts/web.ts';

/** What the common search finds: everything with a page of its own and a name that somebody may look for. */
export const SEARCH_TYPES = ['item', 'quest', 'character', 'recipe', 'landmark', 'tournament', 'shared_goal', 'bounty'] as const satisfies EntityType[];
export type SearchType = (typeof SEARCH_TYPES)[number];

/** What a reader searches for. It is all in the address, so a result can be shared and reopened. */
export type Conditions = {
	text: string;
	/** `<kind>:<name>`, at most one of each kind. They all have to apply. */
	categories: string[];
	method: AcquisitionMethod | null;
	/** What it is. */
	kind?: ItemKind;
	/** What it is good for: some record states this use of it, or a condition that it meets. */
	use?: ItemUse['use'];
	/** The side on which the game client places it. Not one that was only inferred. */
	side?: Surface;
	/** Only what takes a dye by the settings that the release has. */
	dyed?: true;
	/** Only what takes this dye by the settings that the release has. In the address it is `dye` too. */
	takes?: string;
	/** Of a dye: the family of the colour that it is known by. */
	colour?: Colour;
	/** Who sells it: the first of the merchants of this name. */
	shop?: ShopKey;
	/** Missing: the best match first, and without a text by number. `price`: see `tilesOf`. `rarity`: the rarest first. `colour`: dyes by their colour, then what has none. */
	order?: (typeof ORDERS)[number];
};
export const ORDERS = ['name', 'price', 'price-down', 'rarity', 'colour'] as const;
export type ShopKey = `${'item' | 'character'}.${number}`;
const isShopKey = (text: string): text is ShopKey => /^(item|character)\.[1-9][0-9]{0,11}$/.test(text);
export type ReadConditions = Conditions & {
	/** Too long to search for. `text` has only its beginning, to be shown in the field. */
	tooLong: boolean;
	/** Part of the address says nothing this site knows and was left out. */
	ignored: boolean;
};

/** In characters as people count them, about as long as the longest name. */
export const MAX_TEXT = 100;
const MAX_CATEGORY = 200;
/** All results at once: more than any release has. */
export const MAX_RESULTS = 1_000_000;

/** The list of the songs, with their prices. */
export const SONGS = '?songs=all';
/** undefined: the address does not ask for it. null: there cannot be such a list. */
export const readSongsPlace = (params: URLSearchParams) => {
	const songs = params.get('songs');
	return songs === null ? undefined : songs === 'all' || null;
};

/** The number of the merchant that is open beside the list of them. null: none. undefined: it is no number. */
export const readShopPlace = (params: URLSearchParams): number | null | undefined => {
	const shop = params.get('shop');
	return shop === null ? null : /^(0|[1-9][0-9]{0,4})$/.test(shop) ? Number(shop) : undefined;
};

/** In the place of a name: only items of which the release says nothing of this kind. No name of a category has this sign. */
const NOT_STATED = '~none';
export const notStated = (kind: string) => `${kind}:${NOT_STATED}`;
/** The kind of which nothing may be said; null: the key names a category. */
export const notStatedKind = (key: string) => (key.endsWith(`:${NOT_STATED}`) ? key.slice(0, -NOT_STATED.length - 1) : null);

const kindOf = (category: string) => category.slice(0, category.indexOf(':'));

/** One category of each kind: a later one takes the place of an earlier one. */
export function oneOfEachKind(categories: string[]): string[] {
	return [...new Map(categories.map((c) => [kindOf(c), c])).values()];
}

export function readText(params: URLSearchParams): { text: string; tooLong: boolean } {
	const written = (params.get('q') ?? '').replace(/\p{Cc}/gu, ' ').trim();
	const characters = [...written.slice(0, 4 * MAX_TEXT)];
	const tooLong = characters.length > MAX_TEXT || written.length > 4 * MAX_TEXT;
	return { text: characters.slice(0, MAX_TEXT).join(''), tooLong };
}

/** Which page, and the release its list began with; null: the address does not say. */
export type Place = { page: number; release: string | null };

/** null: there cannot be such a page. */
export function readPlace(params: URLSearchParams): Place | null {
	const page = params.get('page') ?? '1';
	return /^[1-9][0-9]{0,4}$/.test(page) ? { page: Number(page), release: params.get('release') || null } : null;
}

/** The first page is always one of the present release, so it names none. */
function withPlace(params: URLSearchParams, page: number, release: string): string {
	if (page > 1) {
		params.set('page', String(page));
		if (release) params.set('release', release);
	}
	const query = params.toString();
	return query && `?${query}`;
}

/** The one spelling of an address of a list, with `?`, or nothing. Empty values say nothing. */
export function listQuery(values: [string, string | null][], page = 1): string {
	const params = new URLSearchParams();
	for (const [name, value] of values) if (value) params.append(name, value);
	return withPlace(params, page, '');
}

/** Accepts any address. An empty value is what an untouched field of the form sends. */
export function readConditions(params: URLSearchParams): ReadConditions {
	const named = params.getAll('category').filter((c) => c !== '');
	const categories = named.filter(
		(c) => c.length <= MAX_CATEGORY && (CLASSIFICATION_KINDS as readonly string[]).includes(kindOf(c))
	);
	const wanted = params.get('method') || null;
	const method = ACQUISITION_METHODS.find((known) => known === wanted) ?? null;
	const sort = params.get('kind') || undefined;
	const kind = ITEM_KINDS.find((known) => known === sort);
	const asked = params.get('use') || undefined;
	const use = USES.find((known) => known === asked);
	const on = params.get('side') || undefined;
	const side = SURFACES.find((known) => known === on);
	const dye = params.get('dye') || undefined;
	const takes = dye !== undefined && /^[1-9][0-9]{0,11}$/.test(dye) ? dye : undefined;
	const shade = params.get('colour') || undefined;
	const colour = COLOURS.find((known) => known === shade);
	const seller = params.get('shop') || undefined;
	const shop = seller !== undefined && isShopKey(seller) ? seller : undefined;
	const sorted = params.get('order') || undefined;
	const order = ORDERS.find((known) => known === sorted);
	return {
		...readText(params),
		categories: oneOfEachKind(categories),
		method,
		...(kind && { kind }),
		...(use && { use }),
		...(side && { side }),
		...(dye === 'stated' && { dyed: true as const }),
		...(takes && { takes }),
		...(colour && { colour }),
		...(shop && { shop }),
		...(order && { order }),
		ignored: categories.length < named.length || method !== wanted || kind !== sort || use !== asked || side !== on || (dye ?? 'stated') !== (takes ?? 'stated') || colour !== shade || shop !== seller || order !== sorted
	};
}

/** The one spelling of the conditions in an address, with `?`, or nothing. */
export function searchQuery({ text, categories, method, kind, use, side, dyed, takes, colour, shop, order }: Conditions, page = 1, release = ''): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (kind) params.set('kind', kind);
	for (const category of categories) params.append('category', category);
	if (method) params.set('method', method);
	if (use) params.set('use', use);
	if (side) params.set('side', side);
	if (takes || dyed) params.set('dye', takes ?? 'stated');
	if (colour) params.set('colour', colour);
	if (shop) params.set('shop', shop);
	if (order) params.set('order', order);
	return withPlace(params, page, release);
}

export type SiteConditions = { text: string; type: SearchType | null };

export function readSiteConditions(
	params: URLSearchParams
): SiteConditions & Pick<ReadConditions, 'tooLong' | 'ignored'> {
	const wanted = params.get('type') || null;
	const type = SEARCH_TYPES.find((known) => known === wanted) ?? null;
	return { ...readText(params), type, ignored: type !== wanted };
}

export function siteQuery({ text, type }: SiteConditions, page = 1, release = ''): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (type) params.set('type', type);
	return withPlace(params, page, release);
}
