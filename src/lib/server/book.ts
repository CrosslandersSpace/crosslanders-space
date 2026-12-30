import { error } from '@sveltejs/kit';
import type { BookNames, BookRow } from '../book/make.ts';
import { thingsIn } from '../book/make.ts';
import { isSorted, SECTIONS_OF, STYLES_OF, type BookKind } from '../contracts/book.ts';
import type { Book } from '../test-site/files.ts';
import { readPictures } from './assets/shown.ts';
import type { AssetSource } from './assets/source.ts';

export async function theBook(locals: App.Locals): Promise<Book> {
	return locals.book ? await locals.book().catch(() => error(503, { message: 'no data', outage: 'failed' })) : error(404);
}
/** `all`: what a search looks through. */
export type BookList = BookKind | 'all';
export const rowsFor = (rows: BookRow[], kind: BookList) => (kind === 'all' ? rows : kind === 'recipes' ? rows.filter((r) => r.recipe) : rows.filter((r) => r.kind === kind));

/** What the script of a list gets: the rows, and the names and pictures of everything in them. */
export type BookData = Pick<Book, 'rows' | 'faces' | 'styles' | 'sizes' | 'grades'> & { kind: BookList; names: BookNames; pictures: Record<string, string> };
export async function readBookList(book: Book, assets: AssetSource, kind: BookList): Promise<BookData> {
	const rows = rowsFor(book.rows, kind);
	const own: readonly string[] = isSorted(kind) ? [...SECTIONS_OF[kind], ...STYLES_OF[kind]] : [];
	const faces = Object.fromEntries(Object.entries(book.faces).filter(([name]) => own.includes(name)));
	const things = [...new Set([...thingsIn({ rows }), ...Object.values(faces)])];
	const labels = new Set([...Object.values(book.styles), ...Object.values(book.sizes), ...rows.flatMap((r) => [r.set, r.grade])].map(String));
	const pictures = await readPictures(assets, things, 160);
	return {
		kind,
		rows,
		faces,
		styles: book.styles,
		sizes: book.sizes,
		grades: book.grades,
		names: {
			items: Object.fromEntries(things.flatMap((id) => (book.names.items[id] ? [[id, book.names.items[id]]] : []))),
			labels: Object.fromEntries(Object.entries(book.names.labels).filter(([label]) => labels.has(label)))
		},
		pictures: Object.fromEntries(Object.entries(pictures).map(([id, p]) => [id, p.path]))
	};
}
