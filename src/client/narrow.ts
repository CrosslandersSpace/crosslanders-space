import type { FoundIndex, FoundItem } from '../lib/contracts/found.ts';
import { LOCALE_NAMES } from '../lib/contracts/locales.ts';
import type { RecordAxis } from '../lib/records/model.ts';
import { groupDigits } from '../lib/display.ts';
import { fitting, type Answers, type Wish } from '../lib/records/overview.ts';
import { tileBreaks } from '../lib/languages/breaks.ts';
import { element, find, languageMark, say, type Own } from './page.ts';
import { connectPaged } from './paged.ts';

/** Kept by the browser for this tab only: a search loads the page anew, and the choice must never be in its address. */
const KEPT = 'crosslanders-space-narrow';
const remembered = () => {
	try {
		return sessionStorage.getItem(KEPT) ?? '';
	} catch {
		return '';
	}
};
const remember = (words: string) => {
	try {
		if (words) sessionStorage.setItem(KEPT, words);
		else sessionStorage.removeItem(KEPT);
	} catch {
		// Then the choice is good for this page only.
	}
};
/** The next list of items opens with it: `axis:answer`. */
export const leadTo = (wish: string) => remember(wish);
/** Which page of the list is open, for this entry of the history. */
type Opened = { narrow?: { choice: string; page: number } } | null;

/** The results of the search narrowed by what is noted about them. */
export function connectNarrow(root: HTMLElement, own: Own) {
	const { m, records, onShow, listed } = own;
	const t = m.narrow;
	/** It stands with the other conditions, beside the list. */
	const form = find(document, 'narrow');
	const fields = [...form.querySelectorAll('select')];
	const status = find(root, 'narrow-status');
	const every = find(root, 'every');
	const part = find(root, 'narrowed');
	let index: FoundIndex | null = null;
	let loading: Promise<FoundIndex | null> | null = null;

	const wishes = (): Wish[] => fields.flatMap((f) => (f.value ? [{ axis: f.dataset.axis as RecordAxis, answer: f.value as keyof Answers }] : []));
	const choice = () => fields.map((f) => `${f.dataset.axis}:${f.value}`).join(' ');
	/** As `FoundAs.svelte` has it: the name of the language is a word of that language. */
	const foundAs = ({ words, text, language }: NonNullable<FoundItem['match']>) => {
		const [before, after] = words.split(LOCALE_NAMES[language!]);
		return element('p', {}, before!, element('span', { lang: language! }, LOCALE_NAMES[language!]), `${after} `, element('span', { lang: language! }, text));
	};
	/** As `Digits.svelte` has them. */
	const digits = (text: string) => element('span', {}, ...groupDigits(text, index!.numbers).flatMap((p): (string | Node)[] => (p.grouped === null ? [p.text] : [element('span', { ariaHidden: 'true' }, p.grouped), element('span', { className: 'raw' }, p.text)])));
	/** As `TileFoot.svelte` has it: how rare it is, and the first of what it costs. */
	const foot = ({ costs = [], pieces, grade }: FoundItem) => {
		const { step, name } = index!.grades[grade ?? -1] ?? { step: 0 };
		const words = costs.map(([coin, amount]) => `${index!.coins[coin]!.name} ${amount}`).join(' + ');
		const parts: HTMLElement[] = [];
		if (step > 0) {
			const stars = element('span', {}, element('span', { ariaHidden: 'true' }, '★'.repeat(step)), ...(name ? [element('span', { className: 'raw' }, name)] : []));
			stars.dataset.rarity = String(step);
			parts.push(stars);
		}
		if (costs[0]) {
			const { name: coin, picture } = index!.coins[costs[0][0]]!;
			const first = element('span', { className: picture ? 'cost' : '' }, picture ? element('img', { className: 'coin', src: picture, alt: '', loading: 'lazy', width: 128, height: 128 }) : coin, ' ', element('b', {}, digits(String(costs[0][1]))), costs.length > 1 ? ' +' : '');
			parts.push(element('span', { className: 'price', title: words }, element('span', { className: 'raw' }, words), ' ', element('span', { ariaHidden: 'true' }, first), ...(pieces ? [' ', digits(pieces)] : [])));
		}
		return parts.length > 0 ? [element('p', { className: 'tile-foot' }, ...parts)] : [];
	};
	/** Where there is no picture: its colour, or the sign of its kind as the page has it. */
	const sign = ({ shade, kind }: FoundItem): Element[] => {
		const drawn = document.querySelector(`#kinds .kind-icon[data-kind="${kind ?? 'dye'}"]`)?.cloneNode(true) as Element | undefined;
		if (!drawn || !shade) return drawn ? [drawn] : [];
		const disc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		for (const [k, v] of Object.entries({ cx: '12', cy: '12', r: '11', fill: shade, stroke: 'currentColor' })) disc.setAttribute(k, v);
		drawn.replaceChildren(disc);
		return [drawn];
	};
	/** The button of the page's own rows, which lays one aside to compare. Without that there is none here either. */
	const lay = (id: string, name: string): Element[] => {
		const mark = every.querySelector('[data-compare]')?.cloneNode(true) as HTMLElement | undefined;
		if (!mark) return [];
		mark.dataset.compare = id;
		mark.ariaLabel = root.dataset.lay!.replace('{name}', () => name);
		return [mark];
	};
	const row = (item: FoundItem) => {
		const { id, name, picture, categories, match, same } = item;
		const link = element('a', { href: root.dataset.item! + id + root.dataset.after! }, name ? element('span', { lang: name.language ?? index!.language }, tileBreaks(name.text, name.language ?? index!.language)) : m.nameless);
		const place = element('span', { className: 'own' });
		place.dataset.record = `item:${id}`;
		/** One line, as on the page: its categories, and how one gets it. */
		const apart = element('p', { className: 'apart note' });
		for (const [n, i] of categories.entries()) {
			const { text, language } = index!.categories[i]!;
			apart.append(n > 0 ? index!.between : '', language === null ? text : element('span', { lang: language ?? index!.language }, text), ...languageMark(m, language));
		}
		if (same) apart.append(categories.length > 0 ? index!.between : '', same);
		return element(
			'li',
			{},
			...(picture ? [element('img', { src: picture, alt: '', loading: 'lazy', width: 160, height: 160 })] : sign(item)),
			link,
			...languageMark(m, name?.language),
			...foot(item),
			...lay(id, name?.text ?? m.nameless),
			place,
			...(match ? [foundAs(match)] : []),
			...(same || categories.length > 0 ? [apart] : [])
		);
	};
	const paged = connectPaged(part, m, (n) => t.count(n, index!.items.length), row, (page) => {
		history.replaceState({ ...(history.state as Opened), narrow: { choice: choice(), page } }, '');
		// Which of them are laid aside is said by compare.ts.
		document.dispatchEvent(new Event('rows-in'));
		listed();
	});

	/** `page`: the one to open; null: the reader stays where they are. */
	function draw(page: number | null) {
		const wanted = wishes();
		if (!index || wanted.length === 0) return;
		find(root, 'narrow-title').textContent = t.results(wanted.map(({ axis, answer }) => (answer === 'none' ? m.overview.stateNone(m.axes[axis]) : m[answer][axis])));
		find(root, 'narrow-none').hidden = !wanted.some((w) => w.answer === 'none');
		if (part.hidden) say(status, t.on);
		part.hidden = false;
		paged.show(fitting(records(), wanted, index.items), page !== null, page ?? 1);
	}
	function showEvery(words: string) {
		every.hidden = false;
		part.hidden = true;
		say(status, words);
		listed();
	}
	async function apply(page: number) {
		const narrowed = wishes().length > 0;
		remember(narrowed ? choice() : '');
		if (!narrowed) return showEvery(t.off);
		// At once: what is not narrowed must not look as if it were.
		every.hidden = true;
		if (!index) {
			listed();
			say(status, t.loading);
			index = await (loading ??= load(root.dataset.found!));
			// Meanwhile the reader can have taken the choice back.
			if (wishes().length === 0) return;
			if (!index) {
				loading = null;
				for (const field of fields) field.value = '';
				remember('');
				return showEvery(t.failed);
			}
		}
		draw(page);
	}
	form.addEventListener('submit', (event) => event.preventDefault());
	form.addEventListener('change', () => void apply(1));
	find(root, 'narrow-off').addEventListener('click', () => {
		for (const field of fields) field.value = '';
		void apply(1);
		document.querySelector<HTMLElement>('[popovertarget="narrow"]')?.focus();
	});
	onShow(() => draw(null), root);

	const kept = new Map(remembered().split(' ').map((w) => w.split(':') as [string, string]));
	for (const field of fields) {
		const answer = kept.get(field.dataset.axis!) ?? '';
		// A word that this field does not have chooses nothing.
		field.value = [...field.options].some((o) => o.value === answer) ? answer : '';
	}
	const opened = (history.state as Opened)?.narrow;
	if (wishes().length > 0) void apply(opened?.choice === choice() ? opened.page : 1);
}

/** The request has the conditions of the page and nothing of the reader: neither what is chosen here nor what is noted. */
const load = (address: string): Promise<FoundIndex | null> =>
	fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer' })
		.then((answer) => (answer.ok ? (answer.json() as Promise<FoundIndex>) : null))
		.catch(() => null);
