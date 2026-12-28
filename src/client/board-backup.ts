import { compareBoards, CHOICES, mergedBoards, readBoards, writeBoards, type Choice } from '../lib/boards/file.ts';
import type { Board } from '../lib/boards/model.ts';
import { newKey, problemOf, type Boards } from './boards.ts';
import { connectFile, question } from './file.ts';

/** Saving all boards as a file, and taking one back. */
export function connectBoardBackup(root: HTMLElement, { m, store, boards, show }: Boards) {
	const t = m.backup;
	const time = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
	const when = (at: string) => time.format(new Date(at));
	let seen: Board[] = [];
	connectFile<{ boards: Board[]; written: string }>(root, {
		words: t,
		name: 'crosslanders-space-boards',
		async write(at) {
			const all = await store.all();
			show(all);
			return { count: all.length, text: writeBoards(all, at) };
		},
		read: async (text) => readBoards(text),
		draw({ boards: theirs, written }, made) {
			seen = boards();
			const { added, same, conflicts, onlyHere } = compareBoards(seen, theirs);
			const about = (b: Board) => t.about(b.name, b.pieces.length, when(b.changed));
			return {
				lines: [t.written(when(written)), t.added(added.length), t.same(same), t.onlyHere(onlyHere), t.conflicts(conflicts.length)],
				questions: conflicts.map(({ here, file }, i) =>
					question(
						here.key,
						i,
						[here.name],
						CHOICES.map((choice): [string, string] => [choice, choice === 'both' ? t.choice.both : `${t.choice[choice]}: ${about(choice === 'here' ? here : file)}`]),
						made
					)
				),
				nothing: added.length === 0 && conflicts.length === 0
			};
		},
		apply({ boards: theirs }, made) {
			const result = mergedBoards(seen, theirs, made as ReadonlyMap<string, Choice>, newKey);
			return result && store.put(result, seen).then(show);
		},
		again: async () => show(await store.all().catch(() => boards())),
		problemOf: (error) => ({ words: m.problem[problemOf(error)], meanwhile: problemOf(error) === 'meanwhile' })
	});
}
