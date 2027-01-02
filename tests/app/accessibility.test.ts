import { globSync, readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import HintText from '../../src/lib/components/HintText.svelte';
import ObjectiveValues from '../../src/lib/components/ObjectiveValues.svelte';
import { GUIDE_SUBJECTS } from '../../src/lib/contracts/articles.ts';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { LOCALE_NAMES, type Locale } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import type { WebEntity } from '../../src/lib/contracts/web.ts';
import { DEALS } from '../../src/lib/filters.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import type { PageTexts } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { Section } from '../../src/lib/server/read-model/systems.ts';
import type { Outage } from '../../src/lib/server/read-model/source.ts';
import { csr } from '../../src/routes/+layout.ts';
import { readerOf } from '../fixtures/guide.ts';
import { refusedReader } from '../../src/lib/server/callers.ts';
import { patchy } from '../fixtures/languages.ts';
import { elements, languageOf, readHtml, textNodes, textOf, within } from '../fixtures/html.ts';
import { changed, longReader, openPage, withoutData } from '../fixtures/pages.ts';

const isErrand = (e: WebEntity) => e.type === 'quest' && e.errandGroup !== null;
const NO_TEXTS: PageTexts = { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } };

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('src/app.css');

/** Contrast as defined by WCAG 2. */
const luminance = (hex: string) =>
	[0, 2, 4]
		.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
		.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
		.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (light! + 0.05) / (dark! + 0.05);
};

describe('styles', () => {
	const coloursOf = (part: string) =>
		new Map([...part.matchAll(/--([a-z-]+): #([0-9a-f]{6});/g)].map(([, name, colour]) => [name!, colour!]));
	it('have one bright look, and every colour by its name', () => {
		expect(contrast('000000', 'ffffff')).toBeCloseTo(21);
		// Without this the browser would draw its own parts, such as lists of choices, dark on a device set to dark.
		expect(css).toContain('color-scheme: light;');
		expect(css).not.toContain('prefers-color-scheme');
		// Colours have a name, and only the names are used.
		expect(css.replace(/--[a-z-]+: #(?:[0-9a-f]{6}|[0-9a-f]{8});/g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl|color:(?! var\(| inherit)/);
		for (const [, value] of css.matchAll(/background[a-z-]*: ([^;]+)/g)) expect(value).toMatch(/^(var\(--(page|mark|button|stage|sky|paper|ink|go|chosen|veil)\)|none)$/);
	});
	it('keep text and controls readable', () => {
		const colours = coloursOf(css);
		const on = (name: string, ground: string) => contrast(colours.get(name)!, colours.get(ground)!);
		for (const name of ['text', 'quiet', 'link']) expect(on(name, 'page'), name).toBeGreaterThanOrEqual(4.5);
		for (const ground of ['button', 'mark']) expect(on('text', ground), ground).toBeGreaterThanOrEqual(4.5);
		expect(on('quiet', 'mark')).toBeGreaterThanOrEqual(4.5);
		// What hangs in the scene.
		for (const name of ['ink', 'ink-quiet']) for (const ground of ['paper', 'chosen']) expect(on(name, ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
		for (const ground of ['go', 'ink']) expect(on('on-dark', ground), ground).toBeGreaterThanOrEqual(4.5);
		// The edge of a field, and the outline of what has the focus.
		for (const name of ['control', 'link']) expect(on(name, 'page'), name).toBeGreaterThanOrEqual(3);
	});
	it('move nothing for a reader who wants no motion', () => {
		const guarded = /@media \(prefers-reduced-motion: no-preference\) \{\n[\s\S]*?\n\}/g;
		// Of page to page either: a press is lost while the browser shows that.
		expect(css).not.toMatch(/@view-transition/);
		expect(css.replace(guarded, '')).not.toMatch(/animation|transition|scroll-behavior|@keyframes/);
	});
	it('do not hide the focus of a control', () => {
		expect(css).toMatch(/svg a:focus-visible rect \{\s*stroke: var\(--link\);\s*stroke-width: 5/);
		// Also with the smallest words that one is in.
		const rem = (pattern: RegExp) => Number(pattern.exec(css)![1]);
		const words = rem(/\nfooter \{[^}]*font-size: ([\d.]+)rem/) * rem(/line-height: ([\d.]+);/);
		expect((words + 2 * rem(/\nsummary \{[^}]*padding-block: ([\d.]+)rem/)) * 16).toBeGreaterThanOrEqual(44);
		expect(css).toMatch(/:is\(a, summary, input, select, button\):focus-visible \{\s*outline: 3px/);
		expect(css.match(/outline: none/g)).toHaveLength(1);
		expect(css).toMatch(/main:focus \{\s*outline: none/);
	});
});

it('no sentence that a script writes names the size of a file', () => {
	for (const m of [MESSAGES.en, MESSAGES.ja]) expect(JSON.stringify(m)).not.toMatch(/\b[KMG]i?B\b|bytes|バイト/);
});

/** One of every kind of page, in a language with and one without its own interface. */
const LISTS: Record<Section, string> = {
	goods: 'guide/economy',
	currencies: 'guide/economy',
	sales: 'guide/economy',
	resources: 'guide/crafting',
	harvest: 'guide/crafting',
	buildings: 'guide/living',
	houses: 'guide/living',
	roles: 'guide/guild',
	offerings: 'guide/guild',
	emotes: 'guide/social',
	mounts: 'guide/explore',
	events: 'guide/activities',
	shared_goals: 'guide/activities',
	bounties: 'guide/activities',
	tournaments: 'guide/activities',
	landmarks: 'guide/explore',
	signs: 'guide/explore',
	chat_expressions: 'guide/social',
	tutorials: 'guide/help',
	controls: 'guide/help',
	settings: 'guide/help',
	announcements: 'guide/news'
};
const ADDRESSES = [
	'/xx',
	...['ja', 'de'].flatMap((locale) =>
		[
			'',
			// The studio has a page for each use of it, none without.
			...VIEWS.filter((v) => v.entityId !== 'required').flatMap((v) => (v.id === 'I04V' ? ['boards', 'outfit'].map((use) => `/${v.path}?for=${use}`) : `/${v.path}`)),
			...sample.entities.flatMap((e) => entityPath(e, locale as Locale, isErrand(e))?.slice(3) ?? []),
			...Object.entries(LISTS).map(([list, path]) => `/${path}?list=${list}`),
			'/guide/economy?list=unknown',
			'/guide/economy?list=1',
			...DEALS.map((d) => `/guide/economy?list=goods&kind=deal:${d}`),
			'/guide/crafting?q=a&by=material',
			'/guide/crafting?q=nothing-has-this-name&kind=rarity:sample-grade',
			`/guide/crafting?q=${'x'.repeat(101)}`,
			'/guide/crafting?list=resources&kind=family:sample-kind',
			'/guide/people?kind=role:gifts&by=liked&q=a',
			'/guide/tasks?by=reward&q=a',
			'/guide/economy?by=offer&q=a',
			'/guide/living?list=buildings&by=material&q=a',
			'/guide/guild?list=offerings&kind=recipient_kind:npc',
			'/guide/activities?list=tournaments&by=reward&q=a',
			'/guide/activities?list=events&kind=event_part:rules',
			'/guide/explore?list=landmarks&q=a',
			'/guide/social?kind=method:level_unlock',
			'/guide/help?list=tutorials&kind=input:touch&q=a',
			`/guide/crafting/7?from=${encodeURIComponent('guide/crafting?q=a')}`,
			'/items?q=a&method=craft',
			'/items?dye=stated&order=name',
			'/guide/quests?kind=side_quest&linked=quest',
			'/guide/quests?kind=errand&linked=level&giver=3',
			'/guide/quests?giver=999',
			...[...GUIDE_SUBJECTS, 'stuck'].map((ask) => `/guide/start?ask=${ask}`),
			'/guide/world?article=sample-tale',
			'/guide/world?story=main',
			'/guide/world?story=3',
			'/guide/world?story=3&part=0',
			'/guide/world?ask=crosslands',
			...['ways', 'people', 'spirits', 'more'].map((show) => `/guide/world?show=${show}`),
			'/guide/start?show=lists',
			'/community/questions?about=quest:81',
			'/community/questions?about=landmark:999',
			...['topics', 'players'].map((show) => `/community/questions?show=${show}`),
			'/community/questions?topic=moving',
			'/community/questions?q=nothing-has-this-name',
			'/guide/world?article=sample-tale&step=sample-tale-two',
			`/items?q=${'x'.repeat(101)}`,
			'/items?q=nothing-has-this-name',
			'/rights',
			'/about',
			'/dialogue/4',
			'/dialogue/4?open=all',
			'/dialogue/4?q=invented',
			`/dialogue/4?q=${'x'.repeat(101)}`,
			'/dialogue/5',
			'/dialogue/81',
			'/search',
			'/search?q=a',
			'/search?q=lantren',
			'/items?q=lantren&method=craft',
			'/guide/explore?list=landmarks&q=nothing-has-this-name',
			`/search?q=${'x'.repeat(101)}`,
			'/guide/people/999999'
		].map((path) => `/${locale}${path}`)
	)
];
const open = async (address: string) => {
	const outage = /^(none|withdrawn|failed) /.exec(address)?.[1] as Outage | undefined;
	const at = address.replace(/^\w+ /, '');
	const data = outage ? withoutData(outage) : address.startsWith('refused ') ? refusedReader : address.startsWith('long ') ? longReader() : address.startsWith('patchy ') ? readerOf(patchy) : undefined;
	return { at, ...(await openPage(at, data)) };
};
/** Lists of several pages. The last one asks for a page of a release that is gone. */
const LONG = [
	'long /ja/guide/quests?page=2',
	'long /de/items?page=2',
	'long /de/items/1000',
	'long /ja/guide/people/3?list=quests&page=2',
	'long /ja/search?q=long&page=3',
	'long /ja/items?q=long&page=2&release=gone'
];
/** With texts in some languages only, and names in none. */
const PATCHY = [
	...['items', 'items/1', 'items/2', 'items/collection', 'guide/people', 'guide/people/3', 'guide/quests', 'guide/quests?opens=all', 'guide/crafting'],
	...['guide/crafting?list=resources', 'guide/tasks/4', 'guide/festivals', 'guide/economy', 'search?q=1']
].map((path) => `patchy /de/${path}`);
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const FIELDS = ['input', 'select', 'textarea'];
/** Sizes of files, parts of a computer, names of files. Nobody who plays needs them. */
const BUILT = /\d\s?([KMG]i?B|bytes?)\b|\b(client|server|program|webgl|database|sqlite|json|javascript file|bundle file)s?\b|\d\s?(キロ|メガ)?バイト|クライアント|サーバ|プログラム|データベース/i;

describe.each([...ADDRESSES, ...LONG, ...PATCHY, 'none /ja/items', 'withdrawn /de/search?q=a', 'failed /ja', 'failed /', 'refused /de/search?q=a', 'refused /ja/items?q=a'])('the page %s', (address) => {
	it('has a title, one main heading, and headings in order that are not repeated in lists', async () => {
		const { title, body } = await open(address);
		expect(title.trim()).not.toBe('');
		const headings = elements(body, ...HEADINGS);
		const levels = headings.map((h) => Number(h.name[1]));
		expect(levels[0]).toBe(1);
		expect(levels.filter((l) => l === 1)).toHaveLength(1);
		levels.forEach((level, i) => expect(level, textOf(headings[i]!)).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1));
		for (const h of headings) {
			expect(textOf(h)).toMatch(/\p{L}/u);
			expect(within(h, 'li'), textOf(h)).toBe(false);
		}
	});
	it('says nothing about how the site or the game is built', async () => {
		const { body } = await open(address);
		const spoken = elements(body).flatMap((e) => ['alt', 'title', 'aria-label', 'placeholder'].flatMap((name) => e.attributes[name] ?? []));
		const found = [...textNodes(body).filter(({ parent }) => !within(parent, 'script', 'template', 'noscript')).map(({ text }) => text), ...spoken].flatMap((text) => (BUILT.test(text) ? [text.trim().slice(0, 120)] : []));
		expect([...new Set(found)]).toEqual([]);
	});
	it('has its landmarks, and those of one kind have different names', async () => {
		const { at, body } = await open(address);
		expect(elements(body, 'main')).toHaveLength(1);
		if (/^\/\w\w(-\w+)?(\/|$|\?)/.test(at) && at !== '/xx') {
			expect(elements(body, 'header')).toHaveLength(1);
			expect(elements(body, 'footer')).toHaveLength(1);
			// The first thing the keyboard reaches leads to the content, which can take the focus.
			const skip = elements(body, 'a', 'button', 'summary', ...FIELDS)[0]!;
			const target = elements(body).find((e) => `#${e.attributes.id}` === skip.attributes.href);
			expect(target).toMatchObject({ name: 'main', attributes: { tabindex: '-1' } });
			// What the reader has noted, and its backup, are reached from everywhere.
			expect(elements(elements(body, 'header')[0]!, 'a').filter((a) => /^\/[\w-]+\/items\/collection$/.test(a.attributes.href ?? ''))).not.toHaveLength(0);
		}
		const ids = new Map(elements(body).map((e) => [e.attributes.id, e]));
		for (const kind of ['nav', 'form']) {
			const names = elements(body, kind).map((e) => {
				const by = ids.get(e.attributes['aria-labelledby'] ?? '-');
				return e.attributes['aria-label'] ?? (by && textOf(by));
			});
			expect(names.every(Boolean), kind).toBe(true);
			expect(new Set(names).size).toBe(names.length);
		}
	});
	it('names its controls and leads the focus only to what is there', async () => {
		const { at, body } = await open(address);
		const all = elements(body);
		const ids = all.flatMap((e) => e.attributes.id ?? []);
		expect(new Set(ids).size).toBe(ids.length);
		for (const e of elements(body, 'a', 'button', 'summary')) expect(e.attributes['aria-label'] ?? textOf(e)).not.toBe('');
		const labels = elements(body, 'label').map((l) => l.attributes.for);
		for (const e of elements(body, ...FIELDS))
			if (e.attributes.type !== 'hidden') expect(labels).toContain(e.attributes.id);
		for (const e of all) {
			for (const id of (e.attributes['aria-describedby'] ?? '').split(' ').filter(Boolean)) expect(ids).toContain(id);
			expect(Number(e.attributes.tabindex ?? -1), 'the order of the page is the order of the focus').toBeLessThanOrEqual(0);
			const [path, id] = (e.attributes.href ?? '').split('#');
			if (id && (path === '' || path!.split('?')[0] === at.split('?')[0])) expect(ids).toContain(id);
		}
	});
	it('says in which language each name of the game is', async () => {
		const { body, data } = await open(address);
		const main = elements(body, 'main')[0]!;
		const { texts } = (data.content ?? {}) as { texts?: PageTexts };
		const known = new Map([...(texts?.texts ?? []), ...(texts?.labels ?? [])].map((t) => [t.text, t.fallback ?? data.locale]));
		// A piece without a letter, such as a full stop, is in no language: a sentence of ours has the same.
		for (const { segments, fallback } of texts?.templates ?? [])
			for (const s of segments) if (typeof s === 'string' && /\p{L}/u.test(s)) known.set(s.trim(), fallback ?? data.locale);
		for (const { text, parent } of textNodes(main))
			for (const [name, language] of known) if (text.trim() === name || text.includes(`: ${name}`)) expect(languageOf(parent), text).toBe(language);
	});
	it('calls every language by its own name in that language, and has no list without an entry', async () => {
		const { at, body } = await open(address);
		const own = at.split('/')[1]!;
		for (const { text, parent } of textNodes(elements(body, 'main')[0]!))
			for (const [locale, name] of Object.entries(LOCALE_NAMES)) if (locale !== own && text.split(/[\s()[\],:]+/).join(' ').includes(name)) expect(languageOf(parent), text).toBe(locale);
		// What the script fills is hidden, or a place that it knows.
		for (const list of elements(body, 'ul', 'ol', 'dl')) if (!('data-part' in list.attributes) && !('hidden' in list.attributes)) expect(elements(list, 'li', 'dt').length, textOf(list)).toBeGreaterThan(0);
	});
	it('leads from a form and from the steps of its results to what was found, past the form', async () => {
		const { at, body } = await open(address);
		const [path, query] = at.split('?');
		for (const form of elements(body, 'form')) if (form.attributes.action) expect(form.attributes.action).toMatch(/#found$/);
		if (!/(^|&)q=[^&]/.test(query ?? '') || !elements(body, 'article', 'h2').length) return;
		const found = elements(body).filter((e) => e.attributes.id === 'found');
		expect(found).toHaveLength(1);
		for (const nav of elements(body, 'nav').filter((n) => n.attributes.class === 'paging'))
			for (const a of elements(nav, 'a')) if (a.attributes.href!.startsWith(`${path}?`)) expect(a.attributes.href).toMatch(/#found$/);
	});
});

it.each(Object.entries(LISTS))('the list %s is what its address shows', async (list, path) => {
	const { data } = await open(`/de/${path}?list=${list}`);
	expect(data.content).toMatchObject({ kind: 'section', section: list });
});

it('errands with one name are told apart by what there is to do, and no list shows a number of ours', async () => {
	const doubled = changed((copy) => {
		for (const [type, id] of [['tournament', copy.entities.find((e) => e.type === 'tournament')!.id], ['quest', copy.entities.find(isErrand)!.id]] as const) {
			copy.entities.push({ ...copy.entities.find((e) => e.type === type && e.id === id)!, id: `9${id}` });
			for (const t of copy.texts.filter((t) => t.ref.type === type && t.ref.id === id)) copy.texts.push({ ...t, ref: { type, id: `9${id}` } });
		}
	});
	const { body } = await openPage('/en/guide/tasks', doubled);
	const twins = elements(body, 'a').filter((a) => a.attributes['aria-describedby']?.startsWith('errand-'));
	expect(twins).toHaveLength(2);
	for (const a of twins) expect(textOf(elements(body, 'ul').find((e) => e.attributes.id === a.attributes['aria-describedby'])!)).not.toBe('');
	for (const path of ['tasks', 'activities?list=tournaments']) expect(textOf((await openPage(`/en/guide/${path}`, doubled)).body)).not.toMatch(/number 9?\d+ on this site/i);
});

it('the things of a set have a stamp and no form of their own, so that a long page stays short', async () => {
	const { body } = await open('/ja/items/collection');
	const sets = elements(body, 'section').filter((e) => 'data-set' in e.attributes);
	expect(sets.length).toBeGreaterThan(0);
	expect(sets.flatMap((e) => elements(e, 'button')).filter((b) => 'data-stamp' in b.attributes).length).toBeGreaterThan(0);
	for (const set of sets) expect(elements(set, ...FIELDS, 'template')).toEqual([]);
	// What every one of them would repeat stands once, above them.
	expect(elements(body, 'details').filter((d) => d.attributes['data-records'] === 'collection')).toEqual([]);
});

it('the subjects of a photo are headings on the page of a quest, and none in a list of errands', () => {
	const objective = {
		kind: 'take_photo' as const,
		things: [],
		// A single subject has no title at all.
		numbers: [0, 1].map((subject) => ({ slot: 'quantity' as const, subject, unit: 'unknown' as const, quantity: { state: 'given' as const, value: 1 } }))
	};
	const page = pageContext('ja', MESSAGES.ja, NO_TEXTS);
	const show = (listed = false) => readHtml(render(ObjectiveValues, { props: { objective, page, listed } }).body);
	expect(elements(show(), 'h4')).toHaveLength(2);
	expect(elements(show(true), ...HEADINGS)).toHaveLength(0);
	expect(elements(show(true), 'p')[0]!.attributes.class).toBe('part');
});

describe('a list of several pages', () => {
	it.each(LONG.slice(0, -1))('has named steps and says where the reader is: %s', async (address) => {
		const { body, title } = await open(address);
		const paging = elements(body, 'nav').filter((n) => n.attributes.class === 'paging');
		// Beside a thing stands the list that it is from, which has steps of its own.
		expect(paging).toHaveLength(address.includes('/items/') ? 2 : 1);
		expect(new Set(paging.map((n) => n.attributes['aria-label'])).size).toBe(paging.length);
		for (const nav of paging) {
			const here = elements(nav).filter((e) => e.attributes['aria-current'] === 'page');
			expect(here.map(textOf)).toEqual([expect.stringMatching(/^\d \/ \d$/)]);
		}
		const [, number] = /[?&]page=(\d)/.exec(address) ?? [];
		if (number) expect(title).toContain(number);
	});
	it('says that it started again as a status', async () => {
		const { body } = await open(LONG.at(-1)!);
		const notices = elements(body).filter((e) => e.attributes.role === 'status').map(textOf);
		// The one for the records of the reader is empty until something is saved.
		expect(notices.filter(Boolean)).toEqual([MESSAGES.ja.search.restarted]);
	});
});

it.each(['/ja/search?q=a&page=999', 'failed /ja/search?q=a', '/ja/guide/people/999999'])('an error page still has the search: %s', async (address) => {
	const { body, status } = await open(address);
	expect(status).toBeGreaterThanOrEqual(404);
	expect(elements(body, 'form')).toHaveLength(1);
	expect(textOf(elements(body, 'h1')[0]!)).toBe(MESSAGES.ja.failure[status === 404 ? 'notFound' : 'noData']);
});

describe('the names of the game', () => {
	it('are checked in every kind of place, also as a part of the name of a recipe', async () => {
		const { body } = await open('/de/guide/crafting/7');
		const [title] = elements(body, 'h1');
		const [name] = elements(title!, 'span');
		expect(textOf(title!)).toBe(`Anleitung: ${textOf(name!)}`);
		expect([languageOf(title!), languageOf(name!)]).toEqual(['de', name!.attributes.lang]);
		expect(name!.attributes.lang).toMatch(/^(ja|en)$/);
	});
	it('keep their own language in every part of a hint', () => {
		const page = { ...pageContext('de', MESSAGES.en, NO_TEXTS), hintOf: () => ({
			complete: false,
			parts: [
				{ text: 'Bring ', fallback: 'en' as const, inferred: false },
				{ text: 'ランプ', fallback: 'ja' as const, inferred: true },
				{ text: 'Lampe', fallback: null, inferred: true },
				{ gap: 'no_text' as const }
			]
		}) };
		const { body } = render(HintText, { props: { quest: { type: 'quest', id: '1' }, objective: { position: 0, hintArgs: null, target: { state: 'not_given' }, targetTags: null, quantity: { state: 'not_given' } }, page } });
		const parts = elements(elements(readHtml(body), 'p')[0]!, 'span').map((e) => [e.attributes.lang, textOf(e)]);
		expect(parts).toEqual([['en', 'Bring'], ['ja', 'ランプ'], ['de', 'Lampe'], [undefined, `[${MESSAGES.en.gap.no_text}]`],
			// In words and once each, whose name is in the language that it names.
			[undefined, MESSAGES.en.shownIn], ['en', 'English'], ['ja', '日本語'],
			// Our own marks, not in a language of the game.
			[undefined, `(${MESSAGES.en.inferredMark})`], [undefined, `(${MESSAGES.en.incompleteMark})`]]);
	});
});

it('pages load no script but those for the island, for the records of the reader, for a model, for a song, for questions about a thing, for a talk and for the book of items', () => {
	expect(csr).toBe(false);
	const root = new URL('../../', import.meta.url);
	for (const file of globSync('src/**/*.svelte', { cwd: root })) {
		const text = read(file.replaceAll('\\', '/'));
		// Those of a model and of a song only wait for a button. The one of the island waits until the page is complete, and that of its places until a place is opened. Questions about a thing bring their titles when one comes to them. A talk goes on from step to step, and a menu from thing to thing and from tab to tab, as the search does to what it has found. A screen opens what it mentions, the dyes stand beside a model, the people beside a person can be found by name, and things of a list can be laid aside to be compared. How large the pictures of a list are is known before it is read in.
		const own = /(CompareBar|ListScreen|MerchantScreen|RecordScript|CollectionScreen|GameScreen|GameTabs|ItemLook|ItemScreen|ItemSearch|PersonScreen|PeopleScreen|ModelView|SongPart|DialogueScript|QuestionsAbout|TalkScripts|\[locale\][\\/]\+page|search[\\/]\+page|book[\\/](?:\[kind\][\\/]\[\[id\]\][\\/])?\+page@)\.svelte$/.exec(file);
		expect(text.match(/<script(?! lang="ts"(?: generics="[^"]*")?>)[^>]*>/g) ?? [], file).toEqual(own?.[1] === 'ItemSearch' ? ['<script type="module" async src={sizes}>'] : own?.[1] === 'RecordScript' ? ['<script type="module" src={words}>', '<script type="module" src={url}>'] : own?.[1] === 'PersonScreen' ? ['<script type="module" src={screen}>', '<script type="module" src={finder}>'] : own?.[1]?.startsWith('[locale]') ? ['<script type="module" src={home}>', '<script type="module" src={starter}>'] : own?.[1] === 'TalkScripts' ? ['<script type="module" src={screen}>', '<script type="module" src={starter}>'] : own ? [`<script type="module" src={${own[1] === 'ItemScreen' || own[1] === 'CollectionScreen' || own[1] === 'PeopleScreen' || own[1] === 'ListScreen' || own[1] === 'MerchantScreen' || own[1]!.startsWith('search') ? 'screen' : own[1] === 'GameScreen' ? 'card' : own[1] === 'CompareBar' ? 'compare' : own[1] === 'ItemLook' ? 'dyes' : 'starter'}}>`] : []);
		expect(text, file).not.toMatch(/\son[a-z]+=\{|\bbind:|\$state\(|\$effect\(|onMount/);
	}
});
