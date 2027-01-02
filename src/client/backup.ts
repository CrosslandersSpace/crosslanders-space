import { compare, conflictKey, merged, readBackup, writeBackup } from '../lib/records/backup.ts';
import { keyOf, type OwnRecord } from '../lib/records/model.ts';
import { thingsOf, type Things } from '../lib/records/overview.ts';
import { connectFile, question } from './file.ts';
import { loadNames } from './names.ts';
import { nameIn, problemOf, shownIn, type Own } from './page.ts';

/** Saving all records as a file, and taking one back. */
export function connectBackup(root: HTMLElement, { m, store, records, show }: Own) {
	const t = m.backup;
	const time = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
	const when = (at: string) => time.format(new Date(at));
	let seen: OwnRecord[] = [];
	/** null: the names could not be loaded. */
	let things: Things | null = null;

	connectFile<{ records: OwnRecord[]; written: string }>(root, {
		words: t,
		name: 'crosslanders-space-records',
		async write(at) {
			const all = await store.all();
			show(all);
			return { count: all.length, text: writeBackup(all, at) };
		},
		async read(text) {
			// Asked for with every file, whatever is in it.
			const names = await loadNames();
			things = names && thingsOf(names);
			return readBackup(text);
		},
		draw({ records: theirs, written }, made) {
			seen = records();
			const found = compare(seen, theirs);
			const gone = things ? theirs.filter((r) => !things!.has(keyOf(r))).length : 0;
			const answer = (field: keyof typeof m.yes, yes: boolean) => (yes ? m.yes : m.no)[field];
			return {
				lines: [
					t.written(when(written)),
					t.added(found.added.length),
					t.same(found.same),
					t.onlyHere(found.onlyHere),
					t.conflicts(found.conflicts.length),
					...(gone > 0 ? [t.gone(gone)] : []),
					...(things ? [] : [t.noNames])
				],
				questions: found.conflicts.map((c, i) =>
					question(
						conflictKey(c),
						i,
						[nameIn(m, things, c.ref), ...shownIn(m, things, c.ref)],
						[
							['here', t.here(answer(c.field, c.here), when(c.hereChanged))],
							['file', t.inFile(answer(c.field, c.file), when(c.fileChanged))]
						],
						made
					)
				),
				nothing: found.added.length === 0 && found.conflicts.length === 0
			};
		},
		apply({ records: theirs }, made) {
			const result = merged(seen, theirs, made as ReadonlyMap<string, 'here' | 'file'>);
			return result && store.put(result, seen).then(show);
		},
		again: async () => show(await store.all().catch(() => records())),
		problemOf: (error) => ({ words: m.problem[problemOf(error)], meanwhile: problemOf(error) === 'meanwhile' })
	});
}
