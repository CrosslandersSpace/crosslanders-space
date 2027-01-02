import type { BookCost, BookLevel, BookOpening, BookPrice, BookRow, BookSeller, LibrarySlot, Word } from '../lib/book/make.ts';
import type { BookWords } from '../lib/book/words.ts';
import { paysFor } from '../lib/book/pays.ts';
import { byColour, COLOURS, familyOf } from '../lib/colours.ts';
import { BOOK_KINDS, DOES, isNoted, isSorted, LIMITS, LUNKER_GRADE, PARTS, PLACES, SEASONS, sectionsOf, SIZES, STYLES_OF, viewsOf, type BookKind, type BookLimit, type BookPlace, type BookSection } from '../lib/contracts/book.ts';
import type { BookData } from '../lib/server/book.ts';
import type { Locale } from '../lib/contracts/locales.ts';
import { softBreaks } from '../lib/languages/breaks.ts';
import { searchKey } from '../lib/contracts/search-key.ts';
import { openBook, type BoardSide } from './book-boards.ts';
import { openDyes } from './book-dyes.ts';
import { openOutfits, type OutfitSide } from './book-outfits.ts';
import { openDyed } from './dyed-pictures.ts';
import { pageFrom } from './bring.ts';
import { markOf, noMarks, openMarks, recipeMark, slotMark, type Mark, type Marks } from './book-marks.ts';
import { openLibrary, pictureKey } from './book-finds.ts';
import { openLook } from './book-look.ts';
import { openSamples } from './book-samples.ts';
import { element } from './page.ts';
import { saying, signOf, useSigns } from './signs.ts';
import { SIGNS, type Sign } from '../lib/book/signs.ts';

/*
 * A list of the book. All of its things are in the page, so every choice shows at once. What is chosen stands in the
 * address, so that the way back leads to the same list. What the reader has and pins is only on the device.
 */
const root = document.querySelector<HTMLElement>('[data-book]')!;
const data = JSON.parse(root.querySelector('[data-part="data"]')!.textContent!) as BookData;
const w = JSON.parse(root.querySelector('[data-part="words"]')!.textContent!) as BookWords;
useSigns(root, data.signs);
const part = <E extends HTMLElement = HTMLElement>(name: string) => root.querySelector<E>(`[data-part="${name}"]`)!;
const language = document.documentElement.lang;
const number = new Intl.NumberFormat(language);
const fill = (words: string, values: Record<string, number>) => words.replace(/\{(\w)\}/g, (_, k: string) => number.format(values[k]!));
const isDecor = data.kind === 'decor';
/** Decorations and clothes: they have sections, sets and styles, and take a dye. */
const sorted = isSorted(data.kind) ? data.kind : null;
const locale = location.pathname.split('/')[1]!;

const wordOf = (id: string): Word => data.names.items[id] ?? [`#${id}`];
const labelOf = (label: number | undefined): Word | null => (label === undefined ? null : (data.names.labels[label] ?? null));
const named = (word: Word, tag: 'b' | 'span' = 'span') => element(tag, { textContent: tag === 'b' ? softBreaks(word[0], word[1] ?? (language as Locale), 8) : word[0], ...(word[1] && { lang: word[1] }) });
const pictureOf = (id: string, size = 100) => {
	const path = data.pictures[id];
	return path ? element('img', { src: path, alt: '', width: size, height: size, loading: 'lazy', decoding: 'async' }) : element('span', { className: 'blank', textContent: size < 66 ? '' : w.noPicture });
};

// ——— What is chosen ———

const VIEWS = viewsOf(data.kind);
const FILTERS = ['view', 'own', 'hue', 'style', 'place', 'set', 'recipe', 'way', 'material', 'size', 'grade', 'does', 'limit', 'tag'] as const;
type Filter = (typeof FILTERS)[number];
type Chosen = Record<Filter | 'q' | 'shelf' | 'season', string>;
const address = new URLSearchParams(location.search);
const chosen = Object.fromEntries([...FILTERS, 'q', 'shelf', 'season'].map((f) => [f, address.get(f) ?? (f === 'view' ? 'pictures' : '')])) as Chosen;
if (!(VIEWS as readonly string[]).includes(chosen.view)) chosen.view = 'pictures';
/** Those that stand only behind the button. On a phone all do. */
const HIDDEN: readonly Filter[] = ['set', 'recipe', 'way', 'material', 'size', 'grade', 'does', 'limit', 'tag'];
const narrow = matchMedia('(max-width: 45rem)');

/** Nothing says how one gets it. */
const isOpen = (r: BookRow) => !r.buy && !r.craft && !r.other && !r.shops && !r.benches && !r.levels;
const byId = new Map(data.rows.map((r) => [r.id, r]));
const costsIn = (r: BookRow) => paysFor(r, data.kind === 'recipes');
const colourOf = (r: BookRow) => data.colours?.[r.id];
const TESTS: Record<Exclude<Filter, 'view'>, (r: BookRow, value: string) => boolean> = {
	own: (r, v) => has(r) === (v === 'yes'),
	hue: (r, v) => { const colour = colourOf(r); return !!colour && familyOf(colour) === v; },
	style: (r, v) => r.style === v,
	place: (r, v) => !!r.where?.includes(v as BookPlace),
	set: (r, v) => (v === 'none' ? r.set === undefined : String(r.set) === v),
	recipe: (r, v) => (v === 'none' ? !r.recipe : !!r.recipe && marks.has(recipeMark(r.recipe)) === (v === 'yes')),
	way: (r, v) => (v === 'buy' || v === 'craft' ? !!r[v] || !!(v === 'buy' ? r.shops : r.benches) || !!r.other?.includes(v === 'buy' ? 'shop' : 'make') : v === 'unknown' ? isOpen(r) : !!r.other?.includes(v as 'quest') || (v === 'level' && !!r.levels)),
	material: (r, v) => costsIn(r).includes(v),
	size: (r, v) => r.size === v,
	grade: (r, v) => String(r.grade) === v,
	does: (r, v) => !!r.does?.includes(v as 'light'),
	limit: (r, v) => (v === 'none' ? !r.limit : v === 'any' ? !!r.limit : r.limit === v),
	// The game has some words twice, as those of a season.
	tag: (r, v) => !!r.tags?.some((t) => String(t) === v || (labelOf(t) !== null && labelOf(t)![0] === labelOf(Number(v))?.[0]))
};
const keys = new Map<string, string>();
const keyFor = (id: string) => keys.get(id) ?? (keys.set(id, searchKey(wordOf(id)[0])), keys.get(id)!);
const fits = (r: BookRow, but?: Filter) => {
	const text = searchKey(chosen.q);
	return (text === '' || keyFor(r.id).includes(text)) && (Object.keys(TESTS) as (keyof typeof TESTS)[]).every((f) => f === but || chosen[f] === '' || TESTS[f](r, chosen[f]));
};

// ——— What the reader has ———

const status = root.querySelector<HTMLElement>(':scope > [data-part="status"]')!;
const tell = (words: string) => {
	status.textContent = words;
	setTimeout(() => status.textContent === words && (status.textContent = ''), 4000);
};
/** Until they are read, and where the browser keeps none, nothing is noted. */
let marks: Marks = noMarks(() => tell(w.failed));
const markFor = (r: BookRow): Mark => (data.kind === 'recipes' && r.recipe ? recipeMark(r.recipe) : markOf(r));
/** What the library takes in several grades is there with any of them. */
/** Whether one notes that one has it. What is used up or handed over nobody ticks off. */
const noted = (r: BookRow) => data.kind === 'recipes' || isNoted(r.kind);
const has = (r: BookRow) => (r.grades ? r.grades.some((g) => marks.has(slotMark([r.id, g], r))) : marks.has(markFor(r)));
const hasIt = (id: string) => {
	const row = byId.get(id);
	return row ? has(row) : false;
};
const rowOf = (id: string) => byId.get(id);
const toggle = (mark: Mark) => void marks.set([mark], !marks.has(mark)).catch(() => tell(w.failed));

// ——— One thing ———

/** Things that are the same but for colour or form are one card. */
type Card = { row: BookRow; same: BookRow[] };
function cardsOf(rows: BookRow[]): Card[] {
	const all = new Map<string, Card>();
	for (const row of rows) {
		const key = row.of ?? row.id;
		const known = all.get(key);
		if (known) known.same.push(row);
		else all.set(key, { row, same: [row] });
	}
	return [...all.values()];
}
/** Without its colour or form, if it stands for several. */
const cardName = ({ row, same }: Card): Word => {
	const [text, lang] = wordOf(row.id);
	const short = same.length > 1 ? text.replace(/\s*[((][^()()]*[))]\s*$|\s+[A-Z]$/, '') : text;
	return lang ? [short, lang] : [short];
};
const costsShown = (price: BookPrice | undefined) =>
	element('span', { className: 'costs' }, ...(price ? price.costs.map(costShown) : ['–']), ...(price?.others ? [element('i', { textContent: '…', title: w.others })] : []));
const costShown = ({ id, amount, any }: BookCost) => {
	const [text] = wordOf(id);
	const shown = element('span', { className: 'cost', title: any ? `${text} ${w.any}` : text }, pictureOf(id, 40), element('span', { className: 'raw', textContent: text }), ` ${number.format(amount)}`);
	return shown;
};
const circle = (mark: Mark, name: string, learned = false) => {
	const button = element('button', { type: 'button', className: learned ? 'mark scroll' : 'mark', ariaLabel: `${mark.axis === 'learned' ? w.learned : w.have}: ${name}`, title: mark.axis === 'learned' ? w.learned : w.have });
	button.addEventListener('click', () => toggle(mark));
	paints.push(() => button.setAttribute('aria-pressed', String(marks.has(mark))));
	return button;
};
/** What follows the marks and the boards without a new list. */
let paints: (() => void)[] = [];
let boards: BoardSide | null = null;
/** With clothes the side is the fitting room. */
let fitting: OutfitSide | null = null;
const paint = () => {
	for (const one of paints) one();
};

/** As many as the game draws. Common things have none, and with some nothing is said: the details tell these apart. */
const starsOf = (r: BookRow) => {
	const stars = element('i', { className: 'stars', textContent: '★'.repeat(r.stars ?? 0) });
	const words = labelOf(r.grade);
	if (words) stars.title = `${w.grade}: ${words[0]}`;
	return stars;
};
/** A flake, a blossom, the sun, a leaf, and a flag for the festivals. */
const DRAWN = { winter: 'M12 3v18M4 7.500l16 9M4 16.500l16-9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500', spring: 'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M12 9.500c-4-6 4-6 0 0M14.500 12c6-4 6 4 0 0M12 14.500c4 6-4 6 0 0M9.500 12c-6 4-6-4 0 0', summer: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', autumn: 'M5 20 16 9M7.500 17.500C4 10 9 4 20 4c0 11-6 16-12.500 13.500', festival: 'M6 21V4M6 4.500h13l-3.500 4 3.500 4H6' };
const isSeason = (limit: BookLimit): limit is (typeof SEASONS)[number] => (SEASONS as readonly string[]).includes(limit);
const limitWords = (limit: BookLimit): Word => (isSeason(limit) ? [w.limits[limit]] : (labelOf(data.festivals[limit]) ?? [w.limit]));
function limitOf(limit: BookLimit, isSaid = false) {
	const shown = element('i', { className: isSeason(limit) ? 'limit' : 'limit festival' });
	shown.dataset.limit = limit;
	const drawn = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	drawn.setAttribute('viewBox', '0 0 24 24');
	const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	line.setAttribute('d', DRAWN[isSeason(limit) ? limit : 'festival']);
	drawn.append(line);
	shown.append(drawn);
	if (isSaid) shown.ariaHidden = 'true';
	else {
		shown.role = 'img';
		shown.title = shown.ariaLabel = isSeason(limit) ? w.limits[limit] : w.limitedTo + limitWords(limit)[0];
	}
	return shown;
}
function cardShown(card: Card): HTMLElement {
	const { row, same } = card;
	const name = cardName(card);
	const isTitle = row.in?.[0]?.[0] === 'titles';
	const open = element('button', { type: 'button', className: 'open' }, ...(isTitle ? [] : [pictureOf(row.id)]), named(name, 'b'));
	open.addEventListener('click', () => press(row, same));
	const shown = element('li', { className: isTitle ? 'piece title' : 'piece' }, open);
	shown.dataset.id = row.id;
	if (same.length > 1 || row.grades) {
		const count = element('i', { className: 'count' });
		shown.append(count);
		paints.push(() => {
			const have = row.grades ? row.grades.filter((g) => marks.has(slotMark([row.id, g], row))).length : same.filter(has).length;
			count.textContent = `${have} / ${row.grades?.length ?? same.length}`;
			shown.classList.toggle('have', have > 0);
		});
	} else if (noted(row)) {
		shown.append(circle(markFor(row), name[0]));
		paints.push(() => shown.classList.toggle('have', marks.has(markFor(row))));
	}
	if (row.stars) shown.append(starsOf(row));
	if (row.limit) shown.append(limitOf(row.limit));
	if (hearable.has(row.id)) shown.append(hearShown(row.id, name));
	if (row.where?.length === 1) shown.append(element('i', { className: 'only' }, saying(row.where[0]!, w.places[row.where[0]!])));
	pinsOn(shown, same.map((r) => r.id), name[0], () => (same.length > 1 ? look(row, same) : boards?.put(row.id)));
	return shown;
}
/** What is worn of these. Only while somebody tries things on. */
const wornOf = (ids: string[]) => ids.filter((id) => (fitting?.countOn([id]) ?? 0) > 0);
const wear = (id: string, ids: string[]) => (wornOf(ids).length > 0 ? fitting!.takeOff(wornOf(ids)) : boards?.put(id));
/** With the figure beside the list a press puts the thing on or takes it off. Else it opens it. */
const press = (row: BookRow, same: BookRow[]) => (fitting?.making() && !root.classList.contains('broad') ? wear(row.id, same.map((r) => r.id)) : look(row, same));
/** The song is played by the one player of the page. */
const hearable = new Set(data.hearable);
function hearShown(id: string, [name, lang]: Word) {
	const button = element('button', { type: 'button', className: 'hear' });
	Object.assign(button.dataset, { hear: `/${locale}/songs/${id}`, page: `/${locale}/items/${id}`, name, ...(lang && { lang }) });
	return button;
}
/** What stands side by side, as the grades of a material or the steps of an enhancement. */
function familyShown(rows: BookRow[]): HTMLElement {
	const places = element('ul', { className: 'places' }, ...rows.map((row) => {
		const name = wordOf(row.id);
		const open = element('button', { type: 'button', className: 'open' }, pictureOf(row.id, 90), named(name, 'b'));
		open.addEventListener('click', () => look(row, rows));
		const shown = element('li', { className: 'place' }, open, ...(row.stars ? [starsOf(row)] : []), ...(row.limit ? [limitOf(row.limit)] : []));
		shown.dataset.id = row.id;
		if (noted(row)) {
			shown.append(circle(markFor(row), name[0]));
			paints.push(() => shown.classList.toggle('have', has(row)));
		}
		return shown;
	}));
	places.style.setProperty('--n', String(sizeOf.get(rows[0]!.line!)));
	return element('div', { className: 'set family' }, places);
}
/** How many belong together, also while some of them are not shown. */
const sizeOf = new Map<string, number>();
for (const { line } of data.rows) if (line) sizeOf.set(line, (sizeOf.get(line) ?? 0) + 1);
/** For what one pays with it, as a way to the lists of these things. */
const usesOf = (id: string) => Object.entries(data.spends[id] ?? {}).map(([kind, n]) => element('a', { className: 'use', href: `/${locale}/book/${kind}?material=${id}` }, w.kinds[kind as BookKind], ' ', element('small', { textContent: number.format(n) })));
/** Money says on its line what one gets it by and what it is good for. */
function purseShown(row: BookRow): HTMLElement {
	const open = element('button', { type: 'button', className: 'open' }, pictureOf(row.id, 80), named(wordOf(row.id), 'b'));
	open.addEventListener('click', () => look(row, [row]));
	const ways = [...(row.buy ? [w.buy] : []), ...(row.craft ? [w.craft] : []), ...(row.other ?? []).map((o) => w.other[o])];
	const uses = [...usesOf(row.id), ...(row.quests ? [element('span', { className: 'use', textContent: fill(w.inQuests, { n: row.quests.length }) })] : [])];
	const line = element('li', { className: 'purse' }, open, element('span', { className: 'cell' }, element('small', { textContent: w.way }), ways.join('・') || w.unknownWay), element('span', { className: 'cell uses' }, element('small', { textContent: w.uses }), ...(uses.length > 0 ? uses : [w.unknownUse])));
	line.dataset.id = row.id;
	return line;
}
/** The plus, while a board is made, and how many are on it. On the board itself they are taken off again, each colour by itself. */
function pinsOn(shown: HTMLElement, ids: string[], name: string, put: () => void) {
	if (!sorted) return;
	const button = element('button', { type: 'button', className: 'pin' });
	if (!isDecor) {
		const open = shown.querySelector('.open')!;
		button.addEventListener('click', () => wear(ids[0]!, ids));
		shown.append(button);
		paints.push(() => {
			const isWorn = wornOf(ids).length > 0;
			if (fitting?.making()) open.setAttribute('aria-pressed', String(isWorn));
			else open.removeAttribute('aria-pressed');
			button.textContent = isWorn ? '−' : '+';
			button.ariaLabel = `${isWorn ? w.takeOffIt : w.wear}: ${name}`;
			shown.classList.toggle('pinned', isWorn);
		});
		return;
	}
	const other = element('i', { className: 'other' });
	const pins = element('i', { className: 'pins' });
	button.textContent = '+';
	button.ariaLabel = `${w.put}: ${name}`;
	button.addEventListener('click', put);
	shown.append(other, button, pins);
	paints.push(() => {
		const n = boards?.countOn(ids) ?? 0;
		pins.textContent = String(n);
		pins.title = fill(w.pinned, { n });
		pins.hidden = n === 0;
		shown.classList.toggle('pinned', n > 0);
		other.hidden = !boards?.isElsewhere(ids);
	});
}
const wayWords = (r: BookRow) => (r.other ?? []).map((o) => w.other[o]).join('・');
/** Without a recipe in the whole list it has no column. */
const isMade = data.rows.some((r) => r.recipe || r.learn);
root.classList.toggle('unmade', !isMade);
function lineShown(card: Card): HTMLElement {
	const { row, same } = card;
	const name = cardName(card);
	const open = element('button', { type: 'button', className: 'open' }, pictureOf(row.id, 66), named(name, 'b'), ...(row.stars ? [starsOf(row)] : []), ...(row.limit ? [limitOf(row.limit)] : []));
	open.addEventListener('click', () => press(row, same));
	const recipe = isMade ? [element('span', { className: 'cell recipe' }, element('small', { textContent: w.recipe }), ...(row.recipe && same.length === 1 ? [circle(recipeMark(row.recipe), name[0], true)] : []), costsShown(row.learn))] : [];
	const first = !noted(row) ? element('i') : same.length > 1 ? element('i', { className: 'count' }) : circle(markFor(row), name[0]);
	const line = element(
		'li',
		{ className: 'way' },
		first,
		open,
		element('span', { className: 'cell' }, element('small', { textContent: w.buy }), costsShown(row.buy)),
		element('span', { className: 'cell' }, element('small', { textContent: w.craft }), costsShown(row.craft)),
		...recipe,
		element('span', { className: 'cell else' }, wayWords(row) || (isOpen(row) ? w.unknownWay : ''))
	);
	line.dataset.id = row.id;
	if (noted(row)) paints.push(() => {
		const have = same.filter((r) => marks.has(markFor(r))).length;
		if (same.length > 1) first.textContent = `${have} / ${same.length}`;
		line.classList.toggle('have', have > 0);
	});
	pinsOn(line, same.map((r) => r.id), name[0], () => (same.length > 1 ? look(row, same) : boards?.put(row.id)));
	return line;
}

// ——— The library ———

const hasSlot = (slot: LibrarySlot) => marks.has(slotMark(slot, byId.get(slot[0])!));
/** Without a grade of its own a thing has the stars that it always has. */
const starsIn = ([id, grade]: LibrarySlot) => grade ?? byId.get(id)!.stars ?? 0;
const library = openLibrary(data.library ?? [], {
	w,
	number,
	list: part('list'),
	index: part('index'),
	seasons: part('seasons'),
	chosen,
	changed: () => changed(),
	fits: (slot) => {
		const text = searchKey(chosen.q);
		return (text === '' || keyFor(slot[0]).includes(text)) && (chosen.own === '' || hasSlot(slot) === (chosen.own === 'yes')) && (chosen.grade === '' || String(starsIn(slot)) === chosen.grade) && (['limit', 'tag'] as const).every((f) => chosen[f] === '' || TESTS[f](byId.get(slot[0])!, chosen[f]));
	},
	has: hasSlot,
	set: (slots, yes) => void marks.set(slots.map((s) => slotMark(s, byId.get(s[0])!)), yes).catch(() => tell(w.failed)),
	paints: (show) => void paints.push(show),
	pictureOf,
	named,
	itemName: wordOf,
	placeName: (id) => data.names.places?.[id] ?? [`#${id}`],
	starsOf: starsIn,
	look: ([id, grade]) => look(byId.get(id)!, [byId.get(id)!], undefined, grade),
	empty: () => emptyShown()
});

// ——— The list ———

const order = new Intl.Collator(language, { numeric: true });
/** Those without a name in this language come after the others. */
const byWord = (a: Word, b: Word) => Number(a[1] !== undefined) - Number(b[1] !== undefined) || order.compare(a[0], b[0]);

type Block = { key: string; name: Word; /** Of a person, instead of a thing. */ portrait?: string | undefined; face: string | undefined; parts: { name: string | null; rows: BookRow[] }[] };
function blocksOf(rows: BookRow[]): Block[] {
	const inSections = (all: BookRow[], kind: string = data.kind) => sectionsOf(kind).flatMap((section) => {
		const own = all.flatMap((row) => (row.in ?? []).filter(([s]) => s === section).map(([, p]) => ({ row, p })));
		if (own.length === 0) return [];
		const list = (PARTS as Partial<Record<string, readonly string[]>>)[section];
		const parts = list ? list.flatMap((p) => { const some = own.filter((o) => o.p === p).map((o) => o.row); return some.length > 0 ? [{ name: w.parts[`${section}.${p}`]!, rows: some }] : []; }) : [{ name: null, rows: own.map((o) => o.row) }];
		return [{ section, parts }];
	});
	if (!sorted) {
		const faceOf = (own: BookRow[]) => own.find((r) => data.pictures[r.id])?.id;
		if (data.kind !== 'all' && data.kind !== 'recipes') {
			if (sectionsOf(data.kind).length === 0) return [{ key: data.kind, name: [w.kinds[data.kind]], face: undefined, parts: [{ name: null, rows }] }];
			return inSections(data.colours ? byTheirColour(rows) : rows).flatMap(({ section, parts }): Block[] => {
				const own = parts.flatMap((p) => p.rows);
				if (section !== 'residents') return [{ key: section, name: [w.groups[`${data.kind}.${section}`]!], face: faceOf(own), parts }];
				return [...Map.groupBy(own, (r) => r.who!)].map(([who, theirs]) => ({ key: `who-${who}`, name: data.names.people?.[who] ?? [`#${who}`], portrait: data.portraits?.[who], face: faceOf(theirs), parts: [{ name: null, rows: theirs }] }));
			});
		}
		// A recipe stands where the thing stands that it makes.
		const made = data.kind === 'recipes' ? inSections(rows.filter((r) => r.kind === 'decor'), 'decor').map(({ section, parts }): Block => ({ key: section, name: [w.sections[section as BookSection]], face: faceOf(parts.flatMap((p) => p.rows)), parts })) : [];
		return made.concat(BOOK_KINDS.flatMap((kind: BookKind): Block[] => {
			const own = rows.filter((r) => r.kind === kind && !(data.kind === 'recipes' && kind === 'decor'));
			return own.length > 0 ? [{ key: kind, name: [w.kinds[kind]] as Word, face: faceOf(own), parts: [{ name: null, rows: own }] }] : [];
		}));
	}
	if (chosen.view !== 'sets') return inSections(rows).map(({ section, parts }) => ({ key: section, name: [w.sections[section as BookSection]], face: data.faces[section as BookSection], parts }));
	const sets = [...Map.groupBy(rows, (r) => r.set)].flatMap(([set, own]) => { const name = labelOf(set); return set !== undefined && name ? [{ key: `set-${set}`, name, face: own[Math.floor(own.length / 2)]!.id, parts: [{ name: null, rows: own }] }] : []; });
	sets.sort((a, b) => byWord(a.name, b.name));
	const rest = rows.filter((r) => labelOf(r.set) === null);
	// Each thing once: here nobody looks for it under two names.
	const once = inSections(rest.map((r) => ({ ...r, in: r.in!.slice(0, 1) })));
	return [...sets, ...(rest.length > 0 ? [{ key: 'set-none', name: [w.noSet] as Word, face: rest[0]!.id, parts: once.map(({ section, parts }) => ({ name: w.sections[section as BookSection], rows: parts.flatMap((p) => p.rows) })) }] : [])];
}
/** Those of several colours, and those of none, come after the others. */
const byTheirColour = (rows: BookRow[]) =>
	[...rows].sort((a, b) => {
		const [one, two] = [colourOf(a), colourOf(b)];
		return one && two ? byColour(one, two) : Number(!one) - Number(!two);
	});
const list = part('list');
const index = part('index');
const distinct = (rows: BookRow[]) => new Set(rows.map((r) => r.id)).size;
function countOn(place: HTMLElement, rows: BookRow[]) {
	const own = [...new Map(rows.map((r) => [r.id, r])).values()];
	if (!own.some(noted)) return void (place.textContent = number.format(own.length));
	paints.push(() => (place.textContent = `${number.format(own.filter(has).length)} / ${number.format(own.length)}`));
}
function showList(): void {
	paints = [];
	if (data.library) {
		part('see').textContent = fill(w.see, { n: library.show() });
		return paint();
	}
	const rows = data.rows.filter((r) => fits(r));
	const blocks = blocksOf(rows);
	root.dataset.view = chosen.view;
	const shown = chosen.view === 'ways' ? lineShown : cardShown;
	const listOf = (some: BookRow[]): HTMLElement[] => {
		if (data.kind === 'currencies') return [element('ul', { className: 'purses' }, ...some.map(purseShown))];
		const flat = chosen.view === 'ways' || data.kind === 'all' || data.kind === 'recipes';
		const families = flat ? [] : [...Map.groupBy(some.filter((r) => r.line), (r) => r.line!).values()];
		const single = flat ? some : some.filter((r) => !r.line);
		return [
			...(families.length > 0 ? [element('div', { className: 'families' }, ...families.map(familyShown))] : []),
			...(single.length > 0 ? [element('ul', { className: chosen.view === 'ways' ? 'ways' : 'cards' }, ...cardsOf(single).map(shown))] : [])
		];
	};
	list.replaceChildren(
		...blocks.map(({ key, name, parts }) => {
			const count = element('small');
			countOn(count, parts.flatMap((p) => p.rows));
			const section = element('section', {}, element('h2', {}, named(name), count), ...parts.flatMap((p) => [...(p.name ? [element('h3', { textContent: p.name })] : []), ...listOf(p.rows)]));
			section.dataset.key = key;
			// So long it is before it is drawn: without it the bar at the side would jump.
			const lines = parts.reduce((sum, p) => sum + Math.ceil(cardsOf(p.rows).length / (chosen.view === 'ways' ? 1 : narrow.matches ? 3 : 9)), 0);
			section.style.setProperty('--tall', `${lines * (chosen.view === 'ways' ? 76 : 138) + 60}px`);
			return section;
		}),
		...(rows.length === 0 ? [emptyShown()] : [])
	);
	index.replaceChildren(
		...blocks.map(({ key, name, face, portrait }) => {
			const button = element('button', { type: 'button' }, ...(portrait ? [element('img', { src: portrait, alt: '', width: 50, height: 50 })] : face ? [pictureOf(face, 50)] : []), named(name, 'b'));
			button.dataset.key = key;
			button.addEventListener('click', () => {
				list.querySelector(`[data-key="${key}"]`)!.scrollIntoView({ block: 'start' });
				requestAnimationFrame(() => follow(key));
			});
			return button;
		})
	);
	index.hidden = blocks.length < 2;
	root.classList.toggle('alone', blocks.length < 2);
	list.scrollTop = 0;
	follow(blocks[0]?.key);
	part('see').textContent = fill(w.see, { n: distinct(rows) });
	paint();
	// The marks on the songs follow the player.
	if (hearable.size > 0) document.dispatchEvent(new CustomEvent('screen-in', { detail: [list] }));
}
function emptyShown() {
	const clear = element('button', { type: 'button', textContent: w.clear });
	clear.addEventListener('click', () => {
		for (const f of FILTERS) if (f !== 'view') chosen[f] = '';
		chosen.q = '';
		search.value = '';
		changed();
	});
	return element('p', { className: 'none' }, w.none, clear);
}
/** The section that is on top is the one that is open. */
let current: string | undefined;
function follow(key: string | undefined) {
	if (key === undefined) return;
	current = key;
	for (const button of index.children as HTMLCollectionOf<HTMLElement>) {
		const on = button.dataset.key === current;
		if (on && button.getAttribute('aria-current') !== 'true') {
			const from = narrow.matches ? button.offsetLeft - index.clientWidth / 2 + button.offsetWidth / 2 : button.offsetTop - index.clientHeight / 2 + button.offsetHeight / 2;
			index.scrollTo(narrow.matches ? { left: from } : { top: from });
		}
		if (on) button.setAttribute('aria-current', 'true');
		else button.removeAttribute('aria-current');
	}
}
list.addEventListener('scroll', () => {
	const top = list.getBoundingClientRect().top + 40;
	follow([...list.querySelectorAll<HTMLElement>('section')].findLast((s) => s.getBoundingClientRect().top <= top)?.dataset.key);
}, { passive: true });

// ——— The choices ———

const eachOnce = <T>(all: T[], key: (one: T) => string) => [...new Map(all.map((one) => [key(one), one] as const).reverse()).values()].reverse();
type Choice = { value: string; words: Word; face?: string | undefined; sign?: Sign | undefined };
/** The two largest have none. */
const signOfSize = (size: string) => SIGNS.find((s) => s === size);
const VIEW_SIGNS = { pictures: 'pictures', ways: 'buy', sets: 'sets' } as const satisfies Record<(typeof VIEWS)[number], Sign>;
const word = (text: string): Word => [text];
function choicesOf(f: Filter): Choice[] {
	const every = { value: '', words: word(w.all) };
	const fromLabels = (labels: (number | undefined)[]) => [...new Set(labels)].flatMap((l) => { const words = labelOf(l); return words ? [{ value: String(l), words }] : []; });
	if (f === 'view') return VIEWS.map((v) => ({ value: v, words: word(w.views[v]), sign: VIEW_SIGNS[v] }));
	if (f === 'own') return [every, { value: 'no', words: word(w.notYet) }, { value: 'yes', words: word(data.library ? w.given : data.kind === 'recipes' ? w.isLearned : w.have) }];
	if (f === 'grade' && data.library) return [every, { value: '0', words: word(w.noStar) }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), words: word('★'.repeat(n)) })), { value: String(LUNKER_GRADE), words: word(w.lunker) }];
	if (f === 'hue') {
		const present = new Set(data.rows.flatMap((r) => { const colour = colourOf(r); return colour ? [familyOf(colour)] : []; }));
		return [every, ...COLOURS.filter((c) => present.has(c)).map((c) => ({ value: c, words: word(w.colours[c]) }))];
	}
	if (f === 'style') return [every, ...(sorted ? STYLES_OF[sorted] : []).flatMap((s) => { const words = labelOf(data.styles[s]); return words ? [{ value: s, words, face: data.faces[s] }] : []; })];
	if (f === 'place') return [every, ...PLACES.map((p) => ({ value: p, words: word(w.places[p]), sign: p }))];
	if (f === 'set') return [every, ...fromLabels(data.rows.map((r) => r.set)).sort((a, b) => byWord(a.words, b.words)), { value: 'none', words: word(w.noSet) }];
	if (f === 'recipe') return [every, { value: 'yes', words: word(w.isLearned) }, { value: 'no', words: word(w.notYet) }, { value: 'none', words: word(w.noRecipe) }];
	if (f === 'way') return [every, { value: 'buy', words: word(w.buy) }, { value: 'craft', words: word(w.craft) }, ...(['quest', 'reward', 'level'] as const).map((o) => ({ value: o, words: word(w.other[o]) })), { value: 'unknown', words: word(w.unknownWay) }].filter(({ value }) => value === '' || data.rows.some((r) => TESTS.way(r, value)));
	if (f === 'material') {
		const times = new Map<string, number>();
		for (const r of data.rows) for (const id of costsIn(r)) times.set(id, (times.get(id) ?? 0) + 1);
		return [every, ...[...times].sort((a, b) => b[1] - a[1]).map(([id]) => ({ value: id, words: wordOf(id), face: id }))];
	}
	if (f === 'size') return [every, ...SIZES.flatMap((s) => { const words = labelOf(data.sizes[s]); return words ? [{ value: s, words, sign: signOfSize(s) }] : []; })];
	if (f === 'grade') return [every, ...fromLabels(data.grades)];
	if (f === 'limit') {
		const present = LIMITS.filter((l) => data.rows.some((r) => r.limit === l));
		return [every, ...(present.length > 1 ? [{ value: 'any', words: word(w.limit) }] : []), ...present.map((l) => ({ value: l, words: limitWords(l) })), ...(present.length > 0 ? [{ value: 'none', words: word(w.alwaysThere) }] : [])];
	}
	if (f === 'tag') {
		const times = new Map<number, number>();
		for (const r of data.rows) for (const tag of r.tags ?? []) times.set(tag, (times.get(tag) ?? 0) + 1);
		return [every, ...eachOnce(fromLabels([...times].sort((a, b) => b[1] - a[1]).map(([tag]) => tag)), (c) => c.words[0])];
	}
	return [every, ...DOES.filter((d) => data.rows.some((r) => r.does?.includes(d))).map((d) => ({ value: d, words: word(w.doing[d]) }))];
}
/** The same choice can stand above the list and behind the button. */
for (const place of root.querySelectorAll<HTMLElement>('[data-filter]')) {
	const f = place.dataset.filter as Filter;
	const choices = choicesOf(f);
	// With one answer there is nothing to choose, unless it is true of some things only.
	const [, only] = choices;
	const tells = f === 'view' ? choices.length > 1 : choices.length > 2 || (!!only && !data.rows.every((r) => TESTS[f](r, only.value)));
	if (!tells) (place.closest<HTMLElement>('.choices > div') ?? place).hidden = true;
	place.replaceChildren(
		...choices.map(({ value, words, face, sign }) => {
			// Above the list the sign is enough. Behind the button the words say what it stands for.
			const button = element('button', { type: 'button' }, ...(face ? [pictureOf(face, 36)] : []), ...(sign ? (place.closest('dialog') ? [signOf(sign), named(words)] : [saying(sign, words[0])]) : [named(words)]));
			button.dataset.value = value;
			if (f === 'hue' && value !== '') {
				Object.assign(button, { className: 'hue', title: words[0], ariaLabel: words[0] });
				button.dataset.hue = value;
				button.replaceChildren();
			}
			button.addEventListener('click', () => {
				chosen[f] = value;
				changed();
			});
			return button;
		})
	);
}
// Where nothing tells the things apart there is nothing to open.
part('filter').hidden = [...root.querySelectorAll<HTMLElement>('.choices > div')].every((place) => place.hidden);
function showChoices() {
	for (const place of root.querySelectorAll<HTMLElement>('[data-filter]')) for (const button of place.children as HTMLCollectionOf<HTMLElement>) button.setAttribute('aria-pressed', String(button.dataset.value === chosen[place.dataset.filter as Filter]));
	const n = FILTERS.filter((f) => f !== 'view' && chosen[f] !== '' && (narrow.matches || HIDDEN.includes(f))).length;
	const badge = root.querySelector<HTMLElement>('[data-part="badge"]');
	if (!badge) return;
	badge.textContent = n > 0 ? String(n) : '';
	badge.hidden = n === 0;
}
function changed() {
	dyes?.close();
	const query = new URLSearchParams(Object.entries(chosen).filter(([f, v]) => v !== '' && !(f === 'view' && v === 'pictures')));
	history.replaceState(history.state, '', location.pathname + (query.size > 0 ? `?${query}` : ''));
	showChoices();
	showList();
}
narrow.addEventListener('change', showChoices);

const search = part<HTMLInputElement>('search');
search.value = chosen.q;
let waiting = 0;
search.form!.addEventListener('submit', (event) => {
	event.preventDefault();
	search.blur();
});
search.addEventListener('input', () => {
	clearTimeout(waiting);
	waiting = window.setTimeout(() => {
		chosen.q = search.value;
		// What is found stands in the list, which lies behind the details.
		if (root.classList.contains('broad')) looking.close();
		changed();
	}, 150);
});
const panel = part<HTMLDialogElement>('panel');
// Where nothing can be narrowed there is no button.
root.querySelector('[data-part="filter"]')?.addEventListener('click', () => panel.showModal());
for (const button of panel.querySelectorAll('[data-close]')) button.addEventListener('click', () => panel.close());
panel.addEventListener('click', (event) => event.target === panel && panel.close());

// ——— One thing, large ———

const linesOf = (lines: Node[][]) => element('ul', { className: 'sellers' }, ...lines.map((line) => element('li', {}, ...line)));
/** The words around a name keep their language, and the name its own. */
const around = (words: string, n: number, who?: Word): Node[] =>
	fill(words, { n }).split('{who}').flatMap((text, i) => [...(i > 0 ? [named(who!)] : []), ...(text ? [document.createTextNode(text)] : [])]);
const person = (id: string): Word => data.names.people?.[id] ?? [`#${id}`];
function openingShown(o: BookOpening, seller?: string): Node[] {
	if (typeof o === 'string') return [document.createTextNode(w.opens[o])];
	if ('home' in o) return around(w.opens.home, o.home);
	return o.who === seller ? around(w.opens.friend, o.friend) : around(w.opens.with, o.friend, person(o.who));
}
function sellerShown({ who, thing, turns, opening, quest, once }: BookSeller, nameless: string): Node[] {
	const added = quest && data.names.quests?.[quest];
	const notes = [...(opening ? [openingShown(opening, who)] : []), ...(added ? [w.addedBy.split('{quest}').flatMap((text, i) => [...(i > 0 ? [named(added)] : []), document.createTextNode(text)])] : []), ...(once ? [[document.createTextNode(w.once)]] : []), ...(turns ? [[document.createTextNode(w.turns)]] : [])];
	return [who || thing ? named(who ? person(who) : wordOf(thing!), 'b') : element('b', { textContent: nameless }), ...notes.map((note) => element('small', {}, ...note))];
}
function levelShown(l: BookLevel): Node[] {
	const words = 'home' in l ? around(w.levelOf.home, l.level) : 'who' in l ? around(w.levelOf.who, l.level, person(l.who)) : around(w.levelOf.of, l.level, data.names.levels?.[l.of] ?? [`#${l.of}`]);
	return [element('b', {}, ...words), element('small', { textContent: l.gives ? w.levelOf.gets : w.levelOf.opened })];
}
function factsOf(row: BookRow, choose: (r: BookRow) => void, same: BookRow[]): HTMLElement[] {
	const [name] = [wordOf(row.id)];
	const about = [...(isGraded && !row.grades ? [labelOf(row.grade) ?? ([w.noGrade] as Word)] : []), labelOf(row.style && data.styles[row.style]), labelOf(row.set)].filter((x) => x !== null);
	const own = element('button', { type: 'button', className: 'wide', hidden: !noted(row) });
	own.addEventListener('click', () => toggle(markFor(row)));
	const follows: (() => void)[] = [];
	const grades = row.grades && library.gradesOf(row.id, row.grades, (show) => follows.push(show));
	const recipe = row.recipe && data.kind !== 'recipes' ? element('button', { type: 'button', className: 'wide', textContent: w.learned }) : null;
	recipe?.addEventListener('click', () => toggle(recipeMark(row.recipe!)));
	const pin = sorted ? element('button', { type: 'button', className: 'wide pinning' }) : null;
	pin?.addEventListener('click', () => {
		const now = dyes?.now();
		if (fitting && fitting.countOn([row.id], now ? now.dye : undefined) > 0) return fitting.takeOff([row.id]);
		boards!.put(row.id, now?.dye, now?.dyeing);
	});
	lookPaint = () => {
		const mark = markFor(row);
		for (const show of follows) show();
		own.textContent = mark.axis === 'learned' ? w.learned : data.library ? w.given : w.have;
		own.setAttribute('aria-pressed', String(marks.has(mark)));
		recipe?.setAttribute('aria-pressed', String(marks.has(recipeMark(row.recipe!))));
		if (pin) {
			pin.hidden = !boards?.making();
			const n = boards?.countOn([row.id], isDecor || dyes?.now() ? (dyes?.now()?.dye ?? null) : undefined) ?? 0;
			pin.textContent = isDecor ? `+ ${w.put}${n > 0 ? `（${number.format(n)}）` : ''}` : n > 0 ? `− ${w.takeOffIt}` : `+ ${(fitting?.countOn([row.id]) ?? 0) > 0 ? w.wearSo : w.wear}`;
		}
		for (const button of swatches) button.classList.toggle('have', hasIt(button.dataset.id!));
	};
	/** On what a dye is shown. */
	const shownOn = samples && samples.of(row).length > 1 ? samples.of(row).map((id) => {
		const button = element('button', { type: 'button', title: wordOf(id)[0], ariaLabel: `${w.shownOn}: ${wordOf(id)[0]}` }, pictureOf(id, 48));
		button.setAttribute('aria-current', String(id === samples.now(row)));
		button.addEventListener('click', () => {
			samples.pick(row, id);
			look(row, same);
		});
		return button;
	}) : [];
	const uses = usesOf(row.id);
	const swatches = same.length > 1 ? same.map((r) => {
		const button = element('button', { type: 'button', title: wordOf(r.id)[0], ariaLabel: wordOf(r.id)[0] }, pictureOf(r.id, 48));
		button.dataset.id = r.id;
		button.setAttribute('aria-current', String(r === row));
		button.addEventListener('click', () => choose(r));
		return button;
	}) : [];
	const fact = (words: string, ...value: (Node | string)[]) => element('div', { className: 'fact' }, element('dt', { textContent: words }), element('dd', {}, ...value));
	const else_ = wayWords(row);
	/** The words of the game, and with each the way to all others that have it. */
	const tagShown = (f: 'limit' | 'tag', value: string, words: Word, ...before: Node[]) => {
		const button = element('button', { type: 'button', title: w.sameTag }, ...before, named(words));
		button.dataset.tag = `${f}:${value}`;
		button.addEventListener('click', () => {
			chosen[f] = value;
			if (narrow.matches) looking.close();
			changed();
		});
		return element('li', {}, button);
	};
	const limitSaid = row.limit && limitWords(row.limit);
	const tags = [
		...(row.limit ? [tagShown('limit', row.limit, isSeason(row.limit) ? limitSaid! : [w.limitedTo + limitSaid![0], ...(limitSaid![1] ? [limitSaid![1]] : [])] as Word, limitOf(row.limit, true))] : []),
		...eachOnce((row.tags ?? []).flatMap((tag) => { const words = labelOf(tag); return words && words[0] !== limitSaid?.[0] ? [{ tag, words }] : []; }), (t) => t.words[0]).map(({ tag, words }) => tagShown('tag', String(tag), words))
	];
	const facts = [
		...(row.buy ? [fact(w.buy, costsShown(row.buy))] : []),
		...(row.craft ? [fact(row.better ? w.better : w.craft, costsShown(row.craft))] : []),
		...(row.learn ? [fact(w.recipe, costsShown(row.learn))] : []),
		...(else_ || (isOpen(row) && !row.better) ? [fact(w.way, else_ || w.unknownWay)] : []),
		...(row.shops ? [fact(w.shops, linesOf(row.shops.map((s) => sellerShown(s, w.machine))))] : []),
		...(row.benches ? [fact(w.benches, linesOf(row.benches.map((s) => sellerShown(s, w.bench))))] : []),
		...(row.levels ? [fact(w.atLevel, linesOf(row.levels.map(levelShown)))] : []),
		...(row.size && data.sizes[row.size] ? [fact(w.size, signOfSize(row.size) ? saying(signOfSize(row.size)!, labelOf(data.sizes[row.size])?.[0] ?? '–') : named(labelOf(data.sizes[row.size]) ?? ['–']))] : []),
		...(row.where?.length ? [fact(w.where, ...row.where.map((p) => saying(p, w.places[p])))] : []),
		...(uses.length > 0 ? [fact(w.uses, element('span', { className: 'uses' }, ...uses))] : []),
		...(row.quests && data.names.quests ? [fact(w.forQuest, element('span', { className: 'asks' }, ...row.quests.flatMap((q) => (data.names.quests![q] ? [named(data.names.quests![q])] : []))))] : [])
	];
	return [
		element('h2', {}, named(name)),
		element('p', {}, ...(row.stars ? [starsOf(row), ' '] : []), ...about.flatMap((a, i) => [...(i > 0 ? ['・'] : []), named(a)])),
		...(swatches.length > 0 ? [element('div', { className: 'swatches', ariaLabel: w.forms }, ...swatches)] : []),
		...(shownOn.length > 0 ? [element('div', { className: 'swatches', ariaLabel: w.shownOn }, ...shownOn)] : []),
		element('div', { className: 'buttons' }, grades ?? own, ...(recipe ? [recipe] : []), ...(pin ? [pin] : [])),
		...(tags.length > 0 ? [element('ul', { className: 'tags', ariaLabel: w.tag }, ...tags)] : []),
		element('dl', {}, ...facts)
	];
}
const isGraded = data.rows.some((r) => r.stars !== undefined);
let lookPaint: (() => void) | null = null;
const dyeMark = (dye: string) => markOf({ id: dye, kind: 'dyes' });
/** The names of the dyes are with the list of the dyes, and nobody needs them before a board has one. */
let dyeWords: Record<string, Word> | null = null;
let dyesComing: Promise<Record<string, Word>> | null = null;
const readDyes = () =>
	(dyesComing ??= fetch(`/${locale}/book/dyes`, { headers: { accept: 'text/html' } })
		.then(async (answer) => {
			if (!answer.ok) throw new Error(String(answer.status));
			dyeWords = (JSON.parse(pageFrom(await answer.text(), answer.url).querySelector('[data-part="data"]')!.textContent!) as BookData).names.items;
			boards?.named();
			return dyeWords;
		})
		.catch(() => ((dyesComing = null), {})));
function dyeName(dye: string): Word | undefined {
	if (!dyeWords) void readDyes();
	return dyeWords?.[dye];
}
const dyes = sorted
	? openDyes(root, {
			w,
			fill,
			hasDye: (dye) => marks.has(dyeMark(dye)),
			noteDye: (dye) => toggle(dyeMark(dye)),
			making: () => boards?.making() ?? false,
			countOn: (id, dye) => boards?.countOn([id], dye) ?? 0,
			pin: (id, dye, dyeing) => boards?.put(id, dye, dyeing),
			chosen: () => lookPaint?.()
		})
	: null;
const samples = data.samples ? openSamples(part('stage'), data.samples, () => again?.()) : null;
/** Opens the same dye once more, when the thing beside it does not take it. */
let again: (() => void) | null = null;
// The thing that has the whole room has an address of its own, and the way back from it is the list.
const LIST = `/${locale}/book/${data.kind}`;
const TITLE = document.title.split(' - ').slice(-2).join(' - ');
/** We go back ourselves, because the reader closed or folded it. */
let returning = false;
function turned(id: string | null, address?: string) {
	document.title = id === null ? TITLE : `${part('facts').querySelector('h2')?.textContent ?? ''} - ${TITLE}`;
	const isThing = location.pathname !== LIST;
	if (id === null) {
		if (!isThing || returning) return;
		if (history.state?.fromList !== true) return history.replaceState(null, '', LIST + location.search);
		returning = true;
		return history.back();
	}
	const to = address ?? (byId.has(id) ? `/${locale}/book/${data.kind === 'all' ? byId.get(id)!.kind : data.kind}/${id}` : null);
	if (to === null || to === location.pathname) return;
	if (isThing) history.replaceState(history.state, '', to + location.search);
	else history.pushState({ fromList: true }, '', to + location.search);
}
addEventListener('popstate', () => {
	const query = new URLSearchParams(Object.entries(chosen).filter(([f, v]) => v !== '' && !(f === 'view' && v === 'pictures')));
	const id = location.pathname === LIST ? null : (/\/(\d+)$/.exec(location.pathname)?.[1] ?? null);
	// What was chosen meanwhile stays chosen.
	if (id === null) history.replaceState(null, '', LIST + (query.size > 0 ? `?${query}` : ''));
	const ours = returning;
	returning = false;
	if (ours) return;
	if (id === null) return looking.close();
	looking.widen();
	if (byId.has(id)) lookAt(id);
	else location.reload();
});
const looking = openLook(part('look'), () => {
	dyes?.end();
	samples?.end();
	lookPaint = null;
	list.querySelector('.chosen')?.classList.remove('chosen');
	root.classList.remove('looking');
	fitting?.turn();
}, {
	root,
	words: w,
	turned,
	whole: (id) => `/${locale}/book/whole/${id}`,
	step(by) {
		// A thing can stand in two sections, and is passed once.
		const cards = [...new Map([...list.querySelectorAll<HTMLElement>('[data-id]')].reverse().map((card) => [`${card.dataset.id}|${card.dataset.grade ?? ''}`, card])).values()].reverse();
		const now = cards.findIndex((card) => card.classList.contains('chosen'));
		const next = cards[now + by];
		if (now < 0 || !next) return;
		next.querySelector<HTMLElement>('.open')?.click();
		next.scrollIntoView({ block: 'nearest' });
	},
	// A thing of this list opens as from the list; of any other there is all but the marks.
	follow(id, name) {
		if (byId.has(id)) return lookAt(id);
		dyes?.end();
		samples?.end();
		lookPaint = null;
		again = null;
		list.querySelector('.chosen')?.classList.remove('chosen');
		looking.show(id, `/${locale}/book/look/${id}`, undefined, [element('h2', { textContent: name })]);
	}
});
function look(row: BookRow, same: BookRow[], change?: Parameters<NonNullable<typeof dyes>['begin']>[2], grade?: number): void {
	list.querySelector('.chosen')?.classList.remove('chosen');
	// What stands side by side has a tile for each. Things in several colours have one tile for all of them, which a filter can give to any.
	const tiles = (row.line ? [row] : [row, ...same]).map((r) => list.querySelector<HTMLElement>(`[data-id="${r.id}"]${grade === undefined ? '' : `[data-grade="${grade}"]`}`));
	tiles.find((tile) => tile !== null)?.classList.add('chosen');
	root.classList.add('looking');
	const thing = samples?.now(row) ?? row.id;
	looking.show(thing, `/${locale}/book/look/${thing}`, data.pictures[pictureKey(grade === undefined ? [thing] : [thing, grade])], factsOf(row, (r) => {
		look(r, same);
		list.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
	}, same), grade, row.id);
	fitting?.turn();
	dyes?.begin(row.id, wordOf(row.id)[0], change);
	again = () => look(row, same);
	if (thing === row.id) samples?.end();
	else samples!.dye(row);
	lookPaint?.();
}
// Escape closes first what was opened last, and a choice above the list wants the list.
document.addEventListener('keydown', (event) => event.key === 'Escape' && !document.querySelector('dialog[open]') && dyes?.close() && event.stopImmediatePropagation(), { capture: true });
for (const place of [index, part('bar')]) place.addEventListener('click', () => dyes?.close(), { capture: true });

const repaint = () => {
	paint();
	lookPaint?.();
	dyes?.paint();
};
// With "not yet" chosen the thing stays where it is until the list is made anew: it would jump away under the finger.
const count = part('count');
const countAll = () => {
	if (count.dataset.collected === undefined) return;
	const [have, all] = data.library ? [library.slots.filter(hasSlot).length, library.slots.length] : [data.rows.filter(has).length, data.rows.length];
	count.textContent = `${number.format(have)} / ${number.format(all)}`;
};
showChoices();
showList();
countAll();
const reading = openMarks().then(
	(own) => {
		marks = own;
		for (const show of [repaint, countAll]) marks.onShow(show);
		countAll();
		if (chosen.own || chosen.recipe) showList();
		else repaint();
	},
	() => {}
);
/** A press before the boards are read counts as soon as they are. */
let early: HTMLElement | null = null;
for (const button of root.querySelectorAll<HTMLElement>('[data-make]')) button.addEventListener('click', () => !boards && (early = button));
const shared = { w, fill, tell, repaint, hasIt, rowOf, pictureOf, costShown, wordOf, dyeName, hasDye: (dye: string) => marks.has(dyeMark(dye)), noteDye: (dye: string) => toggle(dyeMark(dye)), onMarks: (show: () => void) => marks.onShow(show) };
const lookAt = (id: string, change?: Parameters<typeof look>[2]) => {
	const row = byId.get(id);
	if (row) look(row, row.of ? data.rows.filter((r) => r.of === row.of) : [row], change);
};
const openBoards = async () => {
	const [pictures] = await Promise.all([openDyed(), reading]);
	return openBook(root, { ...shared, pictures, look: (id, dye, to) => lookAt(id, { from: dye, to }), place: (place) => { chosen.place = place ?? ''; changed(); } });
};
const openFitting = async () => {
	await reading;
	return (fitting = await openOutfits(root, { ...shared, dyes: dyes!, dyeWords: readDyes, whole: (id) => { looking.widen(); lookAt(id); }, shut: () => root.classList.contains('broad') || looking.close(), formsOf: (id) => { const of = byId.get(id)?.of; return of ? data.rows.filter((r) => r.of === of).map((r) => r.id) : [id]; } }));
};
if (sorted)
	void (isDecor ? openBoards() : openFitting())
		.then((side) => {
			boards = side;
			repaint();
			early?.click();
		})
		.catch(() => {
			for (const button of root.querySelectorAll<HTMLElement>('[data-make]')) button.hidden = true;
		});
// The page of one thing: it is open already, and the script takes it over.
if (root.dataset.opened) {
	lookAt(root.dataset.opened);
	list.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
}
