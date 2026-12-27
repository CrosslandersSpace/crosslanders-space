import type { NameIndex } from '../lib/contracts/names.ts';
import { compare, conflictKey, MAX_BYTES, merged, readBackup, writeBackup, type FileProblem } from '../lib/records/backup.ts';
import type { OwnRecord, RecordRef } from '../lib/records/model.ts';
import { element, find, problemOf, say, type Own } from './page.ts';

type Name = { text: string; language: string | null };
/** null: the names could not be loaded. The answer is the same for every reader: it is never asked for single things. */
async function loadNames(address: string): Promise<((ref: RecordRef) => Name | 'gone' | null) | null> {
	try {
		const answer = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer' });
		if (!answer.ok) return null;
		const index = (await answer.json()) as NameIndex;
		const known = new Map(Object.entries(index.names).map(([type, rows]) => [type, new Map(rows.map(([id, ...name]) => [id, name]))]));
		return ({ type, id }) => {
			const name = known.get(type)?.get(id);
			if (!name) return 'gone';
			const [text, language] = name;
			return text === undefined ? null : { text, language: language ?? index.language };
		};
	} catch {
		return null;
	}
}

/** Saving all records as a file, and taking one back. */
export function connectBackup(root: HTMLElement, { m, store, records, show, onShow }: Own) {
	const t = m.backup;
	const language = document.documentElement.lang;
	const time = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
	const when = (at: string) => time.format(new Date(at));

	onShow((all) => (find(root, 'kept').textContent = m.kept(all.length)));
	const saved = find(root, 'saved');
	find(root, 'save').addEventListener('click', async () => {
		let all: OwnRecord[];
		try {
			show((all = await store.all()));
		} catch (error) {
			return say(saved, m.problem[problemOf(error)]);
		}
		if (all.length === 0) return say(saved, t.nothing);
		const now = new Date();
		const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
		const href = URL.createObjectURL(new Blob([writeBackup(all, now.toISOString())], { type: 'application/json' }));
		element('a', { href, download: `crosslanders-space-records-${day}.json` }).click();
		setTimeout(() => URL.revokeObjectURL(href), 60_000);
		say(saved, t.saved(all.length));
	});

	const field = find<HTMLInputElement>(root, 'file');
	const preview = find<HTMLFormElement>(root, 'preview');
	const facts = find(root, 'facts');
	const conflicts = find(root, 'conflicts');
	const status = find(root, 'status');
	const apply = find<HTMLButtonElement>(root, 'apply');
	/** Of the last chosen file: a slower one before it must not come back. */
	let turn = 0;
	let file: { records: OwnRecord[]; written: string } | null = null;
	let seen: OwnRecord[] = [];
	let nameOf: Awaited<ReturnType<typeof loadNames>> = null;

	const close = (words: string) => {
		file = null;
		preview.hidden = true;
		facts.replaceChildren();
		conflicts.replaceChildren();
		field.value = '';
		say(status, words);
	};
	const nameIn = (ref: RecordRef): HTMLElement => {
		const name = nameOf?.(ref);
		if (name === 'gone') return element('span', {}, m.goneThing(ref.id));
		return name ? element('span', { lang: name.language ?? '' }, name.text) : element('span', {}, m.number(ref.id));
	};

	/** Compares with what is noted now. Choices that were made before stay, as long as they still fit. */
	function draw() {
		const { records: theirs, written } = file!;
		const made = new Map([...conflicts.querySelectorAll('input')].filter((i) => i.checked).map((i) => [i.name, i.value]));
		seen = records();
		const found = compare(seen, theirs);
		const gone = nameOf ? theirs.filter((r) => nameOf!(r) === 'gone').length : 0;
		const lines = [
			t.written(when(written)),
			t.added(found.added.length),
			t.same(found.same),
			t.onlyHere(found.onlyHere),
			t.conflicts(found.conflicts.length),
			...(gone > 0 ? [t.gone(gone)] : []),
			...(nameOf ? [] : [t.noNames])
		];
		facts.replaceChildren(...lines.map((line) => element('li', {}, line)));
		conflicts.replaceChildren(
			...(found.conflicts.length > 0 ? [element('p', { className: 'note' }, t.conflictNote)] : []),
			...found.conflicts.map((c, i) => {
				const key = conflictKey(c);
				const option = (value: 'here' | 'file', words: string) => {
					const radio = element('input', { type: 'radio', name: key, value, id: `conflict-${i}-${value}`, checked: made.get(key) === value });
					return element('label', { htmlFor: radio.id, className: 'choice' }, radio, words);
				};
				const answer = (yes: boolean) => (yes ? m.yes : m.no)[c.field];
				return element(
					'fieldset',
					{},
					element('legend', {}, nameIn(c.ref)),
					option('here', t.here(answer(c.here), when(c.hereChanged))),
					option('file', t.inFile(answer(c.file), when(c.fileChanged)))
				);
			})
		);
		const nothing = found.added.length === 0 && found.conflicts.length === 0;
		apply.hidden = nothing;
		preview.hidden = false;
		return nothing;
	}
	field.addEventListener('change', async () => {
		const mine = ++turn;
		const [chosen] = field.files ?? [];
		if (!chosen) return;
		preview.hidden = true;
		file = null;
		conflicts.replaceChildren();
		const refuse = (words: string) => close(`${words} ${t.unchanged}`);
		if (chosen.size > MAX_BYTES) return refuse(t.problem['too_large' satisfies FileProblem]);
		say(status, t.reading);
		// Asked for with every file, whatever is in it.
		const [text, names] = await Promise.all([chosen.text().catch(() => null), loadNames(root.dataset.names!)]);
		if (mine !== turn) return;
		if (text === null) return refuse(t.unreadable);
		const read = readBackup(text);
		if ('problem' in read) return refuse(t.problem[read.problem]);
		file = read;
		nameOf = names;
		const nothing = draw();
		say(status, nothing ? t.nothingNew : '');
		find(root, 'title').focus();
	});
	find(root, 'cancel').addEventListener('click', () => {
		turn++;
		close(t.cancelled);
		field.focus();
	});
	preview.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!file) return;
		const boxes = [...conflicts.querySelectorAll('fieldset')];
		const open = boxes.filter((b) => !b.querySelector('input:checked'));
		if (open.length > 0) {
			say(status, t.open(open.length));
			open[0]!.querySelector('input')!.focus();
			return;
		}
		const choices = new Map([...conflicts.querySelectorAll('input')].filter((i) => i.checked).map((i) => [i.name, i.value as 'here' | 'file']));
		const result = merged(seen, file.records, choices);
		if (!result) return;
		try {
			show(await store.put(result, seen));
			turn++;
			close(t.done);
			field.focus();
		} catch (error) {
			const problem = problemOf(error);
			say(status, m.problem[problem]);
			if (problem !== 'meanwhile') return;
			show(await store.all().catch(() => records()));
			draw();
		}
	});
}
