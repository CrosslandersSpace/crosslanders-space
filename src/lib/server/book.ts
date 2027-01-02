import { error } from '@sveltejs/kit';
import type { BookNames, BookRow } from '../book/make.ts';
import { levelsIn, menusIn, peopleIn, slotsOf, thingsIn } from '../book/make.ts';
import { paysFor } from '../book/pays.ts';
import { BOOK_KINDS, isSorted, SECTIONS_OF, STYLES_OF, type BookKind } from '../contracts/book.ts';
import type { Book } from '../test-site/files.ts';
import { signPaths, type Sign } from '../book/signs.ts';
import { dyeColours } from './assets/dye-colours.ts';
import { readAllHearable } from './assets/songs.ts';
import { portraitsOf } from './editorial/stories.ts';
import { readGradePictures, readPictures } from './assets/shown.ts';
import type { AssetSource } from './assets/source.ts';

export async function theBook(locals: App.Locals): Promise<Book> {
	return locals.book ? await locals.book().catch(() => error(503, { message: 'no data', outage: 'failed' })) : error(404);
}
/** `all`: what a search looks through. */
export type BookList = BookKind | 'all';
export const rowsFor = (rows: BookRow[], kind: BookList) => (kind === 'all' ? rows : kind === 'recipes' ? rows.filter((r) => r.recipe) : rows.filter((r) => r.kind === kind));

/** What the script of a list gets: the rows, and the names and pictures of everything in them. */
export type BookData = Pick<Book, 'rows' | 'faces' | 'styles' | 'sizes' | 'grades' | 'festivals' | 'library'> & {
	kind: BookList;
	names: BookNames;
	pictures: Record<string, string>;
	signs: Partial<Record<Sign, string>>;
	/** Of the dyes: their colours, and on what they are shown. */
	colours?: Record<string, string>;
	samples?: Record<string, string[]>;
	/** The songs that can be heard here. */
	hearable?: string[];
	/** Of the characters whose quests are here. */
	portraits?: Record<string, string>;
	/** For how many things of each kind one pays with it. */
	spends: Record<string, Partial<Record<BookKind, number>>>;
};
/** As many as the list shows that is narrowed by it. */
function spendsOf(all: BookRow[], own: BookRow[]): NonNullable<BookData['spends']> {
	const counts = new Map(own.map((r) => [r.id, new Map<BookKind, number>()]));
	const count = (kind: BookKind, ids: string[]) => {
		for (const id of new Set(ids)) counts.get(id)?.set(kind, (counts.get(id)!.get(kind) ?? 0) + 1);
	};
	for (const row of all) {
		count(row.kind, paysFor(row));
		// What one makes a thing from is said with the thing.
		if (row.recipe) count('recipes', [...(row.learn?.costs ?? []).map((c) => c.id), ...(row.learnAlso ?? [])]);
	}
	return Object.fromEntries([...counts].flatMap(([id, one]) => (one.size > 0 ? [[id, Object.fromEntries(BOOK_KINDS.flatMap((k) => (one.has(k) ? [[k, one.get(k)!]] : [])))]] : [])));
}
const some = <T>(all: Record<string, T> | undefined, ids: Set<string>): Record<string, T> => Object.fromEntries([...ids].flatMap((id) => (all?.[id] ? [[id, all[id]]] : [])));
export async function readBookList(book: Book, assets: AssetSource, kind: BookList): Promise<BookData> {
	const library = kind === 'finds' ? book.library : undefined;
	const inLibrary = new Set(slotsOf(library).map(([id]) => id));
	// The library also takes gifts, which are a kind of their own here.
	const rows = library ? book.rows.filter((r) => r.kind === kind || inLibrary.has(r.id)) : rowsFor(book.rows, kind);
	const own: readonly string[] = isSorted(kind) ? [...SECTIONS_OF[kind], ...STYLES_OF[kind]] : [];
	const faces = Object.fromEntries(Object.entries(book.faces).filter(([name]) => own.includes(name)));
	const samples = kind === 'dyes' ? book.samples : undefined;
	const things = [...new Set([...Object.values(samples ?? {}).flat(), ...thingsIn({ rows, ...(library && { library }) }), ...Object.values(faces)])];
	const labels = new Set([...Object.values(book.styles), ...Object.values(book.sizes), ...Object.values(book.festivals), ...rows.flatMap((r) => [r.set, r.grade, ...(r.tags ?? [])])].map(String));
	const graded = slotsOf(library).flatMap(([id, grade]) => (grade === undefined ? [] : [[id, grade] as [string, number]]));
	const pictures = { ...(await readPictures(assets, things, 160)), ...(await readGradePictures(assets, graded, 160)) };
	return {
		kind,
		rows,
		faces,
		styles: book.styles,
		sizes: book.sizes,
		grades: book.grades,
		festivals: book.festivals,
		...(library && { library }),
		...(samples && { samples }),
		...(kind === 'dyes' && { colours: Object.fromEntries(await dyeColours(assets)) }),
		...(kind === 'music' && { hearable: await readAllHearable(assets) }),
		...(kind === 'quests' && { portraits: Object.fromEntries([...(await portraitsOf(assets))].flatMap(([id, p]) => (rows.some((r) => r.who === id) ? [[id, p.path]] : []))) }),
		signs: signPaths((await assets.index('signs')).signs),
		spends: spendsOf(book.rows, rows),
		names: {
			...(kind === 'quests' && { quests: book.names.quests }),
			people: some(book.names.people, peopleIn(rows)),
			levels: some(book.names.levels, levelsIn(rows)),
			items: Object.fromEntries([...new Set([...things, ...menusIn(rows)])].flatMap((id) => (book.names.items[id] ? [[id, book.names.items[id]]] : []))),
			labels: Object.fromEntries(Object.entries(book.names.labels).filter(([label]) => labels.has(label))),
			...(library && book.names.places && { places: book.names.places })
		},
		pictures: Object.fromEntries(Object.entries(pictures).map(([id, p]) => [id, p.path]))
	};
}
