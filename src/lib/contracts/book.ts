/**
 * The book of items: every thing stands under one of thirteen kinds, and a decoration in one or more sections. Who sorts
 * them is a person with a tool of ours, not the game: the site gets the result as a file beside the release, and it has only
 * IDs and words of the closed lists below.
 */
export const BOOK_KINDS = ['decor', 'fashion', 'finds', 'tools', 'materials', 'currencies', 'supplies', 'recipes', 'dyes', 'emotes', 'music', 'gifts', 'quests'] as const;
export type BookKind = (typeof BOOK_KINDS)[number];
/** Of these it says how many the reader has. The others are used up or handed over. */
export const COLLECTED: readonly BookKind[] = ['decor', 'fashion', 'finds', 'recipes', 'dyes', 'emotes', 'music'];
/** The kinds that are so large that they have sections. Clothes go from head to foot. */
export const SECTIONS_OF = {
	decor: ['seats', 'tables', 'storage', 'lights', 'rugs', 'floor', 'small', 'walls', 'ceiling', 'plants', 'stations', 'devices', 'building', 'houses'],
	fashion: ['hair', 'hats', 'face', 'tops', 'dresses', 'bottoms', 'shoes', 'backpacks', 'gliders']
} as const satisfies Partial<Record<BookKind, readonly string[]>>;
export type SortedKind = keyof typeof SECTIONS_OF;
export type BookSection = (typeof SECTIONS_OF)[SortedKind][number];
export const PARTS = {
	small: ['food', 'kitchen', 'books', 'electric', 'figures', 'green', 'tools', 'boxes'],
	walls: ['pictures', 'ornaments', 'mirrors', 'signs', 'fittings', 'tiles'],
	building: ['floors', 'walls', 'posts', 'doors', 'windows', 'stairs', 'roofs', 'fences'],
	hair: ['hair', 'beard'],
	hats: ['caps', 'ears', 'covers'],
	face: ['glasses', 'masks', 'others'],
	tops: ['shirts', 'sweaters', 'jackets', 'vests', 'aprons', 'swim'],
	dresses: ['dresses', 'suits'],
	bottoms: ['pants', 'shorts', 'skirts', 'swim'],
	shoes: ['sneakers', 'boots', 'leather', 'sandals', 'feet']
} as const satisfies Partial<Record<BookSection, readonly string[]>>;
export const PLACES = ['home', 'waystation', 'wilderness'] as const;
export type BookPlace = (typeof PLACES)[number];
export const STYLES_OF = {
	decor: ['homey', 'playful', 'natural', 'elegant', 'industrial', 'uncanny'],
	fashion: ['comfy', 'active', 'refined', 'unique', 'workwear']
} as const satisfies Record<SortedKind, readonly string[]>;
export type BookStyle = (typeof STYLES_OF)[SortedKind][number];
export const isSorted = (kind: string): kind is SortedKind => Object.hasOwn(SECTIONS_OF, kind);
export const SIZES = ['small', 'medium', 'large', 'xlarge', 'jumbo'] as const;
export const DOES = ['light', 'sound', 'water', 'fire'] as const;

/** `in`: the sections, each with its part. `of`: the first of the things that are the same but for colour or form. */
export type BookClass = {
	id: string;
	kind: Exclude<BookKind, 'recipes'>;
	in?: [section: BookSection, part?: string][];
	where?: BookPlace[];
	style?: BookStyle;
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
/** The grades of a find in the library of the game: 0 to 5 are drawn with so many stars, and a lunker is above them. */
export const LUNKER_GRADE = 6;
export type BookSource = {
	items: BookClass[];
	/** Of the library: its kinds in their order, and for each set the grade of each of its places. null: this thing has none. */
	library?: { shelves: string[]; grades: Record<string, (number | null)[]> };
	/** A thing that stands for a section or a style. */
	faces: Partial<Record<BookSection | BookStyle, string>>;
	tiles: Partial<Record<BookKind, TilePicture[]>>;
};

const isOne = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);
const isId = (value: unknown): value is string => typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
const all = <T extends string>(list: readonly T[], value: unknown) => value === undefined || (Array.isArray(value) && value.every((v) => isOne(list, v)));
/** What is wrong in a file, in words for who makes it. */
export function bookProblems({ items, library, faces, tiles }: BookSource): string[] {
	const wrong: string[] = [];
	const kinds = new Map<string, BookKind>();
	for (const c of items) {
		const sorted = isSorted(c.kind) ? c.kind : null;
		const fine =
			isId(c.id) &&
			!kinds.has(c.id) &&
			(c.kind as BookKind) !== 'recipes' &&
			isOne(BOOK_KINDS, c.kind) &&
			(sorted !== null) === (c.in !== undefined) &&
			(c.in ?? []).every(([section, part]) => sorted !== null && isOne<string>(SECTIONS_OF[sorted], section) && (section in PARTS) === (part !== undefined) && (part === undefined || (PARTS[section as keyof typeof PARTS] as readonly string[]).includes(part))) &&
			all(PLACES, c.where) &&
			all(DOES, c.does) &&
			(c.style === undefined || (sorted !== null && isOne<string>(STYLES_OF[sorted], c.style))) &&
			(c.size === undefined || isOne(SIZES, c.size)) &&
			(c.rarity === undefined || (Number.isInteger(c.rarity) && c.rarity > 0)) &&
			(c.rank === undefined || Number.isInteger(c.rank)) &&
			(c.of === undefined || isId(c.of));
		if (!fine) wrong.push(`item ${String(c.id)}`);
		kinds.set(c.id, c.kind);
	}
	if (library) {
		if (!Array.isArray(library.shelves) || !library.shelves.every(isId)) wrong.push('library');
		for (const [set, grades] of Object.entries(library.grades)) if (!isId(set) || !grades.every((g) => g === null || (Number.isInteger(g) && g >= 0 && g <= LUNKER_GRADE))) wrong.push(`library set ${set}`);
	}
	for (const [name, id] of Object.entries(faces)) if (!(Object.keys(SECTIONS_OF) as SortedKind[]).some((kind) => kinds.get(id) === kind && [...SECTIONS_OF[kind], ...STYLES_OF[kind]].some((one) => one === name))) wrong.push(`face ${name}`);
	for (const [kind, pictures] of Object.entries(tiles)) if (!isOne(BOOK_KINDS, kind) || !pictures.every((p) => /^[\w-]+\.webp$/.test(p.file) && [p.high, p.left, p.low].every(Number.isFinite))) wrong.push(`tile ${kind}`);
	return wrong;
}
