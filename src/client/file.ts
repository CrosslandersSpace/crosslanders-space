import { MAX_BYTES } from '../lib/records/backup.ts';
import { element, find, say } from './page.ts';

type FileProblem = 'too_large' | 'empty' | 'not_json' | 'not_ours' | 'newer' | 'damaged';
type FileWords = {
	nothing: string;
	saved(n: number): string;
	reading: string;
	problem: Record<FileProblem, string>;
	unreadable: string;
	unchanged: string;
	conflictNote: string;
	open(n: number): string;
	nothingNew: string;
	done: string;
	cancelled: string;
};
/** What a file would change, for the reader: lines, and one question for each difference. */
export type Preview = { lines: string[]; questions: HTMLElement[]; nothing: boolean };
type FileOf<File> = {
	words: FileWords;
	/** The beginning of the name of the file. */
	name: string;
	/** `count` 0: there is nothing to save. */
	write(at: string): Promise<{ count: number; text: string }>;
	/** Everything that the file is checked with is asked for whatever is in it. */
	read(text: string): Promise<File | { problem: FileProblem }>;
	/** Compares with what is there now. `made`: the choices so far, by the names of the fields. */
	draw(file: File, made: ReadonlyMap<string, string>): Preview;
	/** null: a choice is missing. */
	apply(file: File, made: ReadonlyMap<string, string>): Promise<unknown> | null;
	/** Reads what is there now, after another tab has changed it. */
	again(): Promise<unknown>;
	/** The words for a problem, and whether it is that another tab was faster. */
	problemOf(error: unknown): { words: string; meanwhile: boolean };
};

/** One question about a difference. Nothing is chosen for the reader. */
export function question(key: string, i: number, title: (Node | string)[], options: [value: string, words: string][], made: ReadonlyMap<string, string>): HTMLElement {
	return element(
		'fieldset',
		{},
		element('legend', {}, ...title),
		...options.map(([value, words]) => {
			const radio = element('input', { type: 'radio', name: key, value, id: `conflict-${i}-${value}`, checked: made.get(key) === value });
			return element('label', { htmlFor: radio.id, className: 'choice' }, radio, words);
		})
	);
}

/** Saving everything of a kind as a file, and taking one back, in the places of `RecordBackup.svelte`. */
export function connectFile<File>(root: HTMLElement, { words: t, name, write, read, draw: preview, apply: take, again, problemOf }: FileOf<File>) {
	const saved = find(root, 'saved');
	find(root, 'save').addEventListener('click', async () => {
		const now = new Date();
		let made: { count: number; text: string };
		try {
			made = await write(now.toISOString());
		} catch (error) {
			return say(saved, problemOf(error).words);
		}
		if (made.count === 0) return say(saved, t.nothing);
		const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
		const href = URL.createObjectURL(new Blob([made.text], { type: 'application/json' }));
		element('a', { href, download: `${name}-${day}.json` }).click();
		setTimeout(() => URL.revokeObjectURL(href), 60_000);
		say(saved, t.saved(made.count));
	});

	const field = find<HTMLInputElement>(root, 'file');
	const form = find<HTMLFormElement>(root, 'preview');
	const facts = find(root, 'facts');
	const conflicts = find(root, 'conflicts');
	const status = find(root, 'status');
	const apply = find<HTMLButtonElement>(root, 'apply');
	/** Of the last chosen file: a slower one before it must not come back. */
	let turn = 0;
	let file: File | null = null;

	const close = (words: string) => {
		file = null;
		form.hidden = true;
		facts.replaceChildren();
		conflicts.replaceChildren();
		field.value = '';
		say(status, words);
	};
	const choices = () => new Map([...conflicts.querySelectorAll('input')].filter((i) => i.checked).map((i) => [i.name, i.value]));

	/** Choices that were made before stay, as long as they still fit. */
	function draw() {
		const { lines, questions, nothing } = preview(file!, choices());
		facts.replaceChildren(...lines.map((line) => element('li', {}, line)));
		conflicts.replaceChildren(...(questions.length > 0 ? [element('p', { className: 'note' }, t.conflictNote)] : []), ...questions);
		apply.hidden = nothing;
		form.hidden = false;
		return nothing;
	}
	field.addEventListener('change', async () => {
		const mine = ++turn;
		const [chosen] = field.files ?? [];
		if (!chosen) return;
		form.hidden = true;
		file = null;
		conflicts.replaceChildren();
		const refuse = (words: string) => close(`${words} ${t.unchanged}`);
		if (chosen.size > MAX_BYTES) return refuse(t.problem.too_large);
		say(status, t.reading);
		const text = await chosen.text().catch(() => null);
		if (mine !== turn) return;
		if (text === null) return refuse(t.unreadable);
		const found = await read(text);
		if (mine !== turn) return;
		if (typeof found === 'object' && found !== null && 'problem' in found) return refuse(t.problem[(found as { problem: FileProblem }).problem]);
		file = found as File;
		const nothing = draw();
		say(status, nothing ? t.nothingNew : '');
		find(root, 'title').focus();
	});
	find(root, 'cancel').addEventListener('click', () => {
		turn++;
		close(t.cancelled);
		field.focus();
	});
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!file) return;
		const open = [...conflicts.querySelectorAll('fieldset')].filter((b) => !b.querySelector('input:checked'));
		if (open.length > 0) {
			say(status, t.open(open.length));
			open[0]!.querySelector('input')!.focus();
			return;
		}
		try {
			const result = take(file, choices());
			if (!result) return;
			await result;
			turn++;
			close(t.done);
			field.focus();
		} catch (error) {
			const { words, meanwhile } = problemOf(error);
			say(status, words);
			if (!meanwhile) return;
			await again();
			draw();
		}
	});
}
