/**
 * The book of items: every thing stands under one of thirteen kinds, and a decoration in one or more sections. Who sorts
 * them is a person with a tool of ours, not the game: the site gets the result as a file beside the release, and it has only
 * IDs and words of the closed lists below.
 */
export const BOOK_KINDS = ['decor', 'fashion', 'finds', 'tools', 'materials', 'currencies', 'supplies', 'recipes', 'dyes', 'emotes', 'music', 'gifts', 'quests'] as const;
export type BookKind = (typeof BOOK_KINDS)[number];
/** Of these it says how many the reader has. The others are used up or handed over. */
export const COLLECTED: readonly BookKind[] = ['decor', 'fashion', 'finds', 'recipes', 'dyes', 'emotes', 'music'];
export const SECTIONS = ['seats', 'tables', 'storage', 'lights', 'rugs', 'floor', 'small', 'walls', 'ceiling', 'plants', 'stations', 'devices', 'building', 'houses'] as const;
export type BookSection = (typeof SECTIONS)[number];
export const PARTS = {
	small: ['food', 'kitchen', 'books', 'electric', 'figures', 'green', 'tools', 'boxes'],
	walls: ['pictures', 'ornaments', 'mirrors', 'signs', 'fittings', 'tiles'],
	building: ['floors', 'walls', 'posts', 'doors', 'windows', 'stairs', 'roofs', 'fences']
} as const satisfies Partial<Record<BookSection, readonly string[]>>;
export const PLACES = ['home', 'waystation', 'wilderness'] as const;
export type BookPlace = (typeof PLACES)[number];
export const STYLES = ['homey', 'playful', 'natural', 'elegant', 'industrial', 'uncanny'] as const;
export const SIZES = ['small', 'medium', 'large', 'xlarge', 'jumbo'] as const;
export const DOES = ['light', 'sound', 'water', 'fire'] as const;

/** `in`: the sections, each with its part. `of`: the first of the things that are the same but for colour or form. */
export type BookClass = {
	id: string;
	kind: Exclude<BookKind, 'recipes'>;
	in?: [section: BookSection, part?: string][];
	where?: BookPlace[];
	style?: (typeof STYLES)[number];
	size?: (typeof SIZES)[number];
	does?: (typeof DOES)[number][];
	/** From the most common on: 1, 2, 3 … The words for it are those of the game. */
	rarity?: number;
	/** Smaller first, before the order of the release. */
	rank?: number;
	of?: string;
};
/** In percent of the tile. */
export type TilePicture = { file: string; high: number; left: number; low: number };
export type BookSource = {
	items: BookClass[];
	/** A thing that stands for a section or a style. */
	faces: Partial<Record<BookSection | (typeof STYLES)[number], string>>;
	tiles: Partial<Record<BookKind, TilePicture[]>>;
};

const isOne = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);
const isId = (value: unknown): value is string => typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
const all = <T extends string>(list: readonly T[], value: unknown) => value === undefined || (Array.isArray(value) && value.every((v) => isOne(list, v)));
/** What is wrong in a file, in words for who makes it. */
export function bookProblems({ items, faces, tiles }: BookSource): string[] {
	const wrong: string[] = [];
	const seen = new Set<string>();
	for (const c of items) {
		const fine =
			isId(c.id) &&
			!seen.has(c.id) &&
			(c.kind as BookKind) !== 'recipes' &&
			isOne(BOOK_KINDS, c.kind) &&
			(c.kind === 'decor') === (c.in !== undefined) &&
			(c.in ?? []).every(([section, part]) => isOne(SECTIONS, section) && (section in PARTS) === (part !== undefined) && (part === undefined || (PARTS[section as keyof typeof PARTS] as readonly string[]).includes(part))) &&
			all(PLACES, c.where) &&
			all(DOES, c.does) &&
			(c.style === undefined || isOne(STYLES, c.style)) &&
			(c.size === undefined || isOne(SIZES, c.size)) &&
			(c.rarity === undefined || (Number.isInteger(c.rarity) && c.rarity > 0)) &&
			(c.rank === undefined || Number.isInteger(c.rank)) &&
			(c.of === undefined || isId(c.of));
		if (!fine) wrong.push(`item ${String(c.id)}`);
		seen.add(c.id);
	}
	for (const [name, id] of Object.entries(faces)) if (!(isOne(SECTIONS, name) || isOne(STYLES, name)) || !seen.has(id)) wrong.push(`face ${name}`);
	for (const [kind, pictures] of Object.entries(tiles)) if (!isOne(BOOK_KINDS, kind) || !pictures.every((p) => /^[\w-]+\.webp$/.test(p.file) && [p.high, p.left, p.low].every(Number.isFinite))) wrong.push(`tile ${kind}`);
	return wrong;
}
