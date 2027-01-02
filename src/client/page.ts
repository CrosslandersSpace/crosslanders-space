import { softBreaks } from '../lib/languages/breaks.ts';
import { said } from './said.ts';
import { LOCALE_NAMES, type Locale } from '../lib/contracts/locales.ts';
import type { RecordMessages } from '../lib/messages-records.ts';
import { RecordError, openRecords, type RecordProblem, type RecordStore } from '../lib/records/store.ts';
import { GIVEN, givenIn, keyOf, SAID, type Field, type Notes, type OwnRecord, type RecordAxis, type RecordRef, type Said, type Step } from '../lib/records/model.ts';
import { shareOf, type Answers, type Things } from '../lib/records/overview.ts';

/** What the parts of a page share. */
export type Own = {
	m: RecordMessages;
	store: RecordStore;
	/** As last read or written. */
	records(): OwnRecord[];
	/** Tells every part of the page what is noted now. */
	show(records: OwnRecord[]): void;
	/** `of`: with this place the part goes too, when another screen comes. */
	onShow(part: (records: OwnRecord[]) => void, of?: HTMLElement): void;
	/** Tells that other things are listed on the page now. */
	listed(): void;
	onListed(part: () => void, of?: HTMLElement): void;
};

/** Every part has all its places in the HTML of the server. One that is missing is a mistake of ours. */
export function find<E extends HTMLElement = HTMLElement>(root: ParentNode, part: string): E {
	const found = root.querySelector<E>(`[data-part="${part}"]`);
	if (!found) throw new Error(`no part ${part}`);
	return found;
}
export function element<K extends keyof HTMLElementTagNameMap>(
	name: K,
	set: Partial<HTMLElementTagNameMap[K]> = {},
	...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
	const made = Object.assign(document.createElement(name), set);
	made.append(...children);
	return made;
}
/** A status is read out only if it changes, so the same words are said anew. */
export function say(place: HTMLElement, words: string) {
	place.textContent = '';
	setTimeout(() => (place.textContent = words));
}
export const problemOf = (error: unknown): RecordProblem => (error instanceof RecordError ? error.problem : 'failed');

/** How many grades of it the library has: a star and numbers, the same in every language. */
const givenWords = (notes: Notes | undefined): string[] => (givenIn(notes) > 0 ? [`★ ${givenIn(notes)} / ${GIVEN.length}`] : []);
/** What is noted, in one line. */
export const wordsOf = (m: RecordMessages, notes: Notes | undefined): string =>
	[...SAID.flatMap((f) => (notes?.[f] === undefined ? [] : [notes[f] ? m.yes[f] : m.no[f]])), ...givenWords(notes)]
		.join(' · ');

const SIGNS: Partial<Record<Said, string>> = {
	obtained: 'M9.500 18.500 3.500 12.500l2.200-2.200 3.800 3.800 8.800-8.800 2.200 2.200z',
	owned: 'M8 8a4 4 0 0 1 8 0h3l1 12H4L5 8zm2 0h4a2 2 0 0 0-4 0z',
	favorite: 'M12 20.500 4.200 12.700a5 5 0 0 1 7.800-6.200 5 5 0 0 1 7.800 6.200z'
};
/** The same as small signs on a picture. The words are there for who does not see them, and with the mouse. `but`: is said beside them. */
export function signsOf(m: RecordMessages, notes: Notes | undefined, but?: Field): (HTMLElement | string)[] {
	const said = SAID.flatMap((f): (HTMLElement | string)[] => {
		if (notes?.[f] === undefined || (f === but && notes[f])) return [];
		const words = notes[f] ? m.yes[f] : m.no[f];
		const path = SIGNS[f];
		if (!path) return [element('span', {}, words)];
		const drawn = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		drawn.setAttribute('viewBox', '0 0 24 24');
		drawn.setAttribute('aria-hidden', 'true');
		const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		line.setAttribute('d', path);
		drawn.append(line);
		const sign = element('span', { className: 'sign', title: words }, drawn, element('span', { className: 'raw' }, words));
		sign.dataset.noted = notes[f] ? 'yes' : 'no';
		return [sign, ' '];
	});
	return [...said, ...givenWords(notes).map((words) => element('span', {}, words))];
}

/** `things`: null if the names could not be loaded, so that nobody can say what is gone. */
export function nameIn(m: RecordMessages, things: Things | null, ref: RecordRef): HTMLElement {
	const thing = things?.get(keyOf(ref));
	const words = () => (!things ? m.number(ref.id) : !thing ? m.goneThing(ref.id) : thing.withheld ? m.withheldThing(ref.id) : m.nameless);
	const name = thing?.name ? element('span', { lang: thing.name.language }, softBreaks(thing.name.text, thing.name.language, 12)) : words();
	// A recipe has the name of what it makes, and an item can have the same number.
	return element('span', {}, ...(ref.type === 'recipe' ? [`${m.recipe}: `] : []), name);
}

export const shownIn = (m: RecordMessages, things: Things | null, ref: RecordRef) => languageMark(m, things?.get(keyOf(ref))?.name?.language);
/** Which language a text is in, if it is not that of the reader: as `ShownIn.svelte` has it. */
export function languageMark(m: RecordMessages, language: Locale | null | undefined): HTMLElement[] {
	if (!language || language === document.documentElement.lang) return [];
	return [element('small', {}, '\u00a0[', element('span', { className: 'raw' }, `${m.shownIn}\u00a0`), element('span', { lang: language }, LOCALE_NAMES[language]), ']')];
}

const percent = (tenths: number) => new Intl.NumberFormat(document.documentElement.lang, { style: 'percent', maximumFractionDigits: 1 }).format(tenths / 1000);
/** `whole`: how many there are in all is known. Otherwise there is no share, only what was noted. */
export function shareWords(m: RecordMessages, axis: RecordAxis, answers: Answers, whole: boolean): string {
	const { yes, no, none } = answers;
	const share = shareOf(answers);
	const words = !whole || share === null ? null : share === 0 && yes > 0 ? m.under(percent(1)) : percent(share);
	return `${whole ? m.share(m.axes[axis], yes, yes + no + none, words) : m.counted(m.axes[axis], yes)}${m.stop}${m.restOf(m.no[axis], no, none)}`;
}

/** Takes back what a button has changed, but nothing that was changed since. `then` gets the focus, because the button goes. */
export async function takeBack({ m, store, records, show }: Own, steps: Step[], button: HTMLElement, status: HTMLElement, then: HTMLElement) {
	try {
		const { records: after, left } = await store.undo(steps);
		show(after);
		say(status, [...(left < steps.length ? [m.many.undone] : []), ...(left > 0 ? [m.left(left)] : [])].join(' '));
		button.hidden = true;
		then.focus();
	} catch (error) {
		show(records());
		say(status, m.problem[problemOf(error)]);
	}
}

function partsOnPage<Told extends unknown[]>() {
	let parts: { part: (...told: Told) => void; of: HTMLElement | undefined }[] = [];
	return {
		add: (part: (...told: Told) => void, of?: HTMLElement) => void parts.push({ part, of }),
		tell(...told: Told) {
			parts = parts.filter(({ of }) => of?.isConnected !== false);
			for (const { part } of parts) part(...told);
		}
	};
}
export async function openOwn(): Promise<Own> {
	const store = await openRecords(typeof indexedDB === 'undefined' ? undefined : indexedDB);
	let known = await store.all();
	const parts = partsOnPage<[OwnRecord[]]>();
	const lists = partsOnPage<[]>();
	const show = (records: OwnRecord[]) => {
		known = records;
		parts.tell(records);
	};
	const again = () => void store.all().then(show, () => {});
	store.watch(again);
	// A page that the browser kept while the reader was on another one shows what was noted there.
	addEventListener('pageshow', (event) => event.persisted && again());
	return { m: said().records, store, records: () => known, show, onShow: (part, of) => (parts.add(part, of), part(known)), listed: () => lists.tell(), onListed: (part, of) => (lists.add(part, of), part()) };
}
