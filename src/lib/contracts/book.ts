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
/** Of the smaller kinds: a thing stands in one of these. The others stand all together. */
export const GROUPS_OF = {
	materials: ['raw', 'fruits', 'greens', 'vegetables', 'nuts', 'pigments', 'moon', 'gems'],
	supplies: ['boosts', 'garden', 'seeds', 'throw', 'charms', 'open'],
	dyes: ['clothes', 'patterns', 'hairs', 'sails', 'things', 'rooms', 'covers', 'outside'],
	emotes: ['alone', 'dance', 'together', 'titles'],
	music: ['instruments', 'songs'],
	gifts: ['friends', 'offerings', 'spirits', 'special'],
	quests: ['residents', 'spirits', 'events', 'others']
} as const satisfies Partial<Record<BookKind, readonly string[]>>;
export type GroupedKind = keyof typeof GROUPS_OF;
export type BookGroup = (typeof GROUPS_OF)[GroupedKind][number];
export const sectionsOf = (kind: string): readonly string[] => ({ ...SECTIONS_OF, ...GROUPS_OF } as Record<string, readonly string[]>)[kind] ?? [];
export const PARTS = {
	floor: ['statues', 'green', 'signs', 'screens', 'bath', 'heat', 'camp', 'games', 'others'],
	small: ['food', 'kitchen', 'books', 'electric', 'figures', 'green', 'tools', 'boxes'],
	walls: ['pictures', 'ornaments', 'mirrors', 'signs', 'fittings', 'tiles'],
	building: ['floors', 'walls', 'posts', 'doors', 'windows', 'stairs', 'roofs', 'fences'],
	hair: ['hair', 'beard'],
	hats: ['caps', 'ears', 'covers'],
	face: ['glasses', 'masks', 'others'],
	tops: ['shirts', 'sweaters', 'jackets', 'vests', 'aprons', 'swim'],
	dresses: ['dresses', 'suits'],
	bottoms: ['pants', 'shorts', 'skirts', 'swim'],
	shoes: ['sneakers', 'boots', 'leather', 'sandals', 'feet'],
	boosts: ['axe', 'pickaxe', 'shovel', 'machete', 'shears', 'fishingRod'],
	rooms: ['wallpaper', 'flooring'],
	covers: ['roofs', 'ceilings']
} as const satisfies Partial<Record<BookSection | BookGroup, readonly string[]>>;
export const PLACES = ['home', 'waystation', 'wilderness'] as const;
export type BookPlace = (typeof PLACES)[number];
export const STYLES_OF = {
	decor: ['homey', 'playful', 'natural', 'elegant', 'industrial', 'uncanny'],
	fashion: ['comfy', 'active', 'refined', 'unique', 'workwear']
} as const satisfies Record<SortedKind, readonly string[]>;
export type BookStyle = (typeof STYLES_OF)[SortedKind][number];
export const isSorted = (kind: string): kind is SortedKind => Object.hasOwn(SECTIONS_OF, kind);
export const VIEWS = ['pictures', 'ways', 'sets'] as const;
/** The ways of showing a list. What a quest hands out has nothing to compare, and of money the list says it all at once. */
export const viewsOf = (kind: string): readonly (typeof VIEWS)[number][] => (isSorted(kind) ? VIEWS : ['finds', 'currencies', 'quests', 'all'].includes(kind) ? ['pictures'] : ['pictures', 'ways']);
/** Gifts are no collection, but the library takes them, and there and here it is the same mark. */
export const isNoted = (kind: string) => kind === 'gifts' || (COLLECTED as readonly string[]).includes(kind);
export const SIZES = ['small', 'medium', 'large', 'xlarge', 'jumbo'] as const;
/** What a thing does or is, where the game has no word of its own that a reader sees. The words of the game are the tags. */
export const DOES = ['light', 'sit', 'stack', 'electric', 'machine', 'toy', 'bear'] as const;
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export const FESTIVALS = ['wildflower', 'bears', 'shadows', 'gifting'] as const;
/** When only one can get a thing. */
export const LIMITS = [...SEASONS, ...FESTIVALS] as const;
export type BookLimit = (typeof LIMITS)[number];

/**
 * `in`: the sections, each with its part. `of`: the first of the things that are the same but for colour or form. `line`: the
 * first of those that stand side by side, as the grades of a material. `who`: the character whose quest it is for.
 */
export type BookClass = {
	id: string;
	kind: Exclude<BookKind, 'recipes'>;
	in?: [section: BookSection | BookGroup, part?: string][];
	where?: BookPlace[];
	style?: BookStyle;
	size?: (typeof SIZES)[number];
	does?: (typeof DOES)[number][];
	limit?: BookLimit;
	/** From the most common on: 1, 2, 3 … The words for it are those of the game. */
	rarity?: number;
	/** Smaller first, before the order of the release. */
	rank?: number;
	of?: string;
	line?: string;
	who?: string;
};
/** In percent of the tile. */
export type TilePicture = { file: string; high: number; left: number; low: number };
/** The grades of a find in the library of the game: 0 to 5 are drawn with so many stars, and a lunker is above them. */
export const LUNKER_GRADE = 6;
/** How a tool gets better: by its use, grade after grade, and then along each line for what the steps cost. */
export type Upgrade = {
	tool: string;
	/** `id`: where a grade is a thing of its own. `use`: how much of its use is asked for; 0 is where one starts. */
	grades: { id?: string; use: number }[];
	lines: string[][];
};
/** `never`: nobody makes it, and the files have one and the same stand-in for it. `each`: many things have this one number, and each is made of other things. */
export const MAKINGS = ['never', 'each'] as const;
export type Making = (typeof MAKINGS)[number];
/** Every thing that an upgrade names. */
export const inUpgrade = ({ tool, grades, lines }: Upgrade): string[] => [tool, ...grades.flatMap((g) => g.id ?? []), ...lines.flat()];
export type BookSource = {
	items: BookClass[];
	upgrades?: Upgrade[];
	makings?: Record<string, Making>;
	/** Of the library: its kinds in their order, and for each set the grade of each of its places. null: this thing has none. */
	library?: { shelves: string[]; grades: Record<string, (number | null)[]> };
	/** A thing that stands for a section or a style. */
	faces: Partial<Record<BookSection | BookStyle, string>>;
	tiles: Partial<Record<BookKind, TilePicture[]>>;
	/** On what the dyes of a section, or of a part of it, are shown: `things`, `rooms.wallpaper`. */
	samples?: Record<string, string[]>;
	/** Items of the release that nobody has met in the game: they are nowhere on the site. */
	unseen?: string[];
};

const isOne = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);
const isId = (value: unknown): value is string => typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
const all = <T extends string>(list: readonly T[], value: unknown) => value === undefined || (Array.isArray(value) && value.every((v) => isOne(list, v)));
/** What is wrong in a file, in words for who makes it. */
export function bookProblems({ items, library, faces, tiles, samples, upgrades = [], makings = {}, unseen = [] }: BookSource): string[] {
	const wrong: string[] = [];
	const kinds = new Map<string, BookKind>();
	for (const c of items) {
		const sorted = isSorted(c.kind) ? c.kind : null;
		const fine =
			isId(c.id) &&
			!kinds.has(c.id) &&
			(c.kind as BookKind) !== 'recipes' &&
			isOne(BOOK_KINDS, c.kind) &&
			sectionsOf(c.kind).length > 0 === (c.in !== undefined) &&
			(c.in ?? []).every(([section, part]) => sectionsOf(c.kind).includes(section) && (section in PARTS) === (part !== undefined) && (part === undefined || (PARTS[section as keyof typeof PARTS] as readonly string[]).includes(part))) &&
			all(PLACES, c.where) &&
			all(DOES, c.does) &&
			(c.limit === undefined || isOne(LIMITS, c.limit)) &&
			(c.style === undefined || (sorted !== null && isOne<string>(STYLES_OF[sorted], c.style))) &&
			(c.size === undefined || isOne(SIZES, c.size)) &&
			(c.rarity === undefined || (Number.isInteger(c.rarity) && c.rarity > 0)) &&
			(c.rank === undefined || Number.isInteger(c.rank)) &&
			[c.of, c.line, c.who].every((id) => id === undefined || isId(id));
		if (!fine) wrong.push(`item ${String(c.id)}`);
		kinds.set(c.id, c.kind);
	}
	if (library) {
		if (!Array.isArray(library.shelves) || !library.shelves.every(isId)) wrong.push('library');
		for (const [set, grades] of Object.entries(library.grades)) if (!isId(set) || !grades.every((g) => g === null || (Number.isInteger(g) && g >= 0 && g <= LUNKER_GRADE))) wrong.push(`library set ${set}`);
	}
	for (const u of upgrades) if (!inUpgrade(u).every((id) => kinds.get(id) === 'tools') || u.grades.length === 0 || !u.grades.every((g) => Number.isInteger(g.use) && g.use >= 0)) wrong.push(`upgrade ${u.tool}`);
	for (const [id, making] of Object.entries(makings)) if (!kinds.has(id) || !isOne(MAKINGS, making)) wrong.push(`making ${id}`);
	for (const [name, id] of Object.entries(faces)) if (!(Object.keys(SECTIONS_OF) as SortedKind[]).some((kind) => kinds.get(id) === kind && [...SECTIONS_OF[kind], ...STYLES_OF[kind]].some((one) => one === name))) wrong.push(`face ${name}`);
	for (const [kind, pictures] of Object.entries(tiles)) if (!isOne(BOOK_KINDS, kind) || !pictures.every((p) => /^[\w-]+\.webp$/.test(p.file) && [p.high, p.left, p.low].every(Number.isFinite))) wrong.push(`tile ${kind}`);
	for (const [place, things] of Object.entries(samples ?? {})) {
		const [section = '', part] = place.split('.');
		if (!sectionsOf('dyes').includes(section) || (part !== undefined && !(PARTS as Record<string, readonly string[]>)[section]?.includes(part)) || !things.every((id) => kinds.has(id))) wrong.push(`samples ${place}`);
	}
	if (!Array.isArray(unseen) || !unseen.every((id) => isId(id) && !kinds.has(id))) wrong.push('unseen');
	return wrong;
}
