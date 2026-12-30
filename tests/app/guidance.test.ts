import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Component } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isGuidance } from '../../src/lib/contracts/guidance.ts';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { resolveView, VIEWS, type ViewId } from '../../src/lib/contracts/views.ts';
import { inTheirLanguage } from '../../src/lib/server/their-language.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { readSiteConditions } from '../../src/lib/search-address.ts';
import { readPage, sampleSource } from '../../src/lib/server/read-model/read.ts';
import { readSiteSearch } from '../../src/lib/server/read-model/site-search.ts';
import { readWithSections } from '../../src/lib/server/read-model/systems.ts';

type Language = 'en' | 'ja' | 'de';
const view = (id: ViewId) => VIEWS.find((v) => v.id === id)!;
const read = (id: ViewId, list: string | null = null, page = 1, locale: Language = 'en') =>
	readWithSections(sampleSource, view(id), locale, page, list);
const m = MESSAGES.en.guidance;

describe('the views', () => {
	it('show these lists, beside the festivals or in place of nothing', async () => {
		const shown = async (id: ViewId, list: string | null = null) => {
			const { content, sections } = await read(id, list);
			return [content?.kind === 'section' ? content.section : content?.kind, sections.map((s) => [s.key, s.count])];
		};
		const activities = [[null, null], ['events', 1], ['shared_goals', 2], ['bounties', 1], ['tournaments', 2]];
		expect(await shown('G10')).toEqual(['records', activities]);
		expect(await shown('G10', 'tournaments')).toEqual(['tournaments', activities]);
		expect(await shown('G11')).toEqual(['mounts', [['mounts', 1], ['landmarks', 1], ['signs', 2]]]);
		expect(await shown('G13')).toEqual(['controls', [['controls', 2], ['tutorials', 1], ['settings', 2]]]);
		expect(await shown('G15')).toEqual(['announcements', [['announcements', 2]]]);
		expect((await read('G11', 'tournaments')).content).toBeNull();
		expect((await read('G13', null, 2)).content).toBeNull();
	});
	it('have a page for each record, under the address of its own view only', async () => {
		for (const [type, id, path] of [
			['tournament', '16', 'guide/activities'],
			['shared_goal', '61', 'guide/activities'],
			['bounty', '63', 'guide/activities'],
			['landmark', '15', 'guide/explore'],
			['tutorial', '18', 'guide/help'],
			['announcement', '19', 'guide/news']
		] as const) {
			expect(entityPath({ type, id }, 'ja')).toBe(`/ja/${path}/${id}`);
			const found = resolveView(`${path}/${id}`)!;
			expect(await readPage(sampleSource, found.view, found.entityId, 'en')).toMatchObject({ kind: 'entity', entity: { type, id } });
			expect(await readPage(sampleSource, found.view, '1', 'en')).toBeNull();
			expect(await readPage(sampleSource, found.view, id, 'en', 2)).toBeNull();
		}
	});
});

describe('the search', () => {
	const find = async (address: string) => {
		const found = await readSiteSearch(sampleSource, readSiteConditions(new URLSearchParams(address)), 'en', { page: 1, release: null });
		return found!.results.map((r) => [r.ref.type, r.ref.id, r.twin]);
	};
	it('finds landmarks and tournaments, and says that two have one name', async () => {
		expect(await find('q=sample+mill')).toEqual([['landmark', '15', false]]);
		expect(await find('q=凧大会&type=tournament')).toEqual([['tournament', '16', true], ['tournament', '17', true]]);
	});
	it('does not find tutorials and announcements, which have no name', async () => {
		expect(await find('q=notice')).toEqual([]);
		expect(await find('q=glide')).toEqual([]);
		expect(readSiteConditions(new URLSearchParams('type=tutorial'))).toMatchObject({ type: null, ignored: true });
	});
});

it('the words are translated completely', () => {
	const keys = (value: object): string[] =>
		Object.entries(value).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
	expect(keys(MESSAGES.ja.guidance)).toEqual(keys(MESSAGES.en.guidance));
	for (const [key, text] of Object.entries(MESSAGES.ja.guidance)) if (typeof text === 'string') expect(text, key).toMatch(/[ぁ-んァ-ヶ一-龠]/);
});

describe('on the page', () => {
	let server: ViteDevServer;
	beforeAll(async () => {
		server = await createServer({
			configFile: false,
			logLevel: 'error',
			plugins: [svelte({ configFile: false })],
			appType: 'custom',
			optimizeDeps: { noDiscovery: true },
			server: { middlewareMode: true, hmr: false, ws: false, watch: null }
		});
	}, 60_000);
	afterAll(() => server.close());

	/** What is there without JavaScript. */
	async function render(name: string, props: Record<string, unknown>) {
		const { default: component } = (await server.ssrLoadModule(`/src/lib/components/${name}.svelte`)) as { default: Component };
		const { render } = (await server.ssrLoadModule('svelte/server')) as typeof import('svelte/server');
		const html = inTheirLanguage(render(component, { props }).body).replace(/<!--.*?-->/gs, '');
		return { html, text: html.replace(/<[^>]+>/g, ' ').replaceAll('&lt;', '<').replaceAll('&quot;', '"').replace(/\s+/g, ' ') };
	}
	const contextOf = (texts: Parameters<typeof pageContext>[2], locale: Language) => pageContext(locale, messagesFor(locale).messages, texts);
	async function record(id: ViewId, entity: string, locale: Language = 'en') {
		const content = await readPage(sampleSource, view(id), entity, locale);
		if (content?.kind !== 'entity' || !isGuidance(content.entity)) throw new Error('no such record');
		const page = contextOf(content.texts, locale);
		return { page, record: content.entity, ...(await render('GuidanceRecord', { record: content.entity, page })) };
	}
	async function list(id: ViewId, key: string, locale: Language = 'en') {
		const { content } = await read(id, key, 1, locale);
		if (content?.kind !== 'section') throw new Error('not a section');
		return render('SectionList', { content, page: contextOf(content.texts, locale) });
	}

	it('a landmark says once what was not read, never that there is none, and leads back to the list', async () => {
		const { text, html } = await record('G11', '15');
		expect(text).toContain(m.notRead([m.location, m.facilities].join(', ')));
		expect(html).toContain(`<a href="/en/guide/explore?list=landmarks">${m.all.landmark}</a>`);
		expect((await record('G10', '16')).html).toContain('<a href="/en/guide/activities?list=tournaments">');
		expect((await list('G11', 'landmarks')).text).toContain(MESSAGES.en.recorded.landmarks);
	});

	it('a tournament tells itself from one with the same title, in the list and on its page', async () => {
		const { text, html } = await record('G10', '16');
		expect(text).toContain(`${m.number('17')}`);
		expect(text).toMatch(/differs in: rewards/);
		expect(html).toContain('href="/en/guide/activities/17"');
		const shown = await list('G10', 'tournaments');
		expect(shown.text).toContain(`${m.number('16')}: ${m.sameTitleCount(1)} rewards`);
		expect(shown.text).toContain(m.places(2));
		expect(shown.text).toContain(m.places(1));
	});

	it('entry and rewards are candidates, with raw numbers and inferred places', async () => {
		const { text } = await record('G10', '16');
		expect(text.split(MESSAGES.en.systems.state.candidate)).toHaveLength(3);
		// Once, whether or not the export gives it as a reason.
		expect(text.split(m.placesInferred)).toHaveLength(2);
		expect(text).toContain(MESSAGES.en.systems.raw(800));
		expect(text).not.toContain('×800');
		expect(text).toContain(m.placeKind.top_percent(10));
		expect(text).toContain(m.rewardsNotFound);
		expect(text).toContain(m.notRead([m.schedule, m.limits, m.playerRequirements].join(', ')));
		expect(text).toContain(m.tournaments);
	});

	it('a tutorial has its texts by step and input, and no hint and no condition in words', async () => {
		const { text, page, record: tutorial } = await record('G13', '18');
		expect(page.wordOf(tutorial)).toEqual({ text: '“You can glide.” – Tutorial 18', fallback: null, name: 'You can glide.' });
		expect(text).toMatch(/Step 1 You can glide\. Step 2 Controller Hold \[button\] to glide\. Keyboard and mouse Press \[button\]/);
		expect(text).toContain(m.button);
		const { state, reason } = MESSAGES.en.systems;
		// Once, not under a heading for a hint again.
		expect(text.split(reason.description_and_hint_not_told_apart)).toHaveLength(2);
		expect(text).toContain(MESSAGES.en.systems.silent(`${m.playerGroup}, ${m.feature}`));
		expect(text).toContain(`${m.conditions} ${state.candidate} ${reason.condition_types_not_understood}`);
	});

	it('announcements are texts of the client, and the page says that they are not the current ones', async () => {
		for (const [locale, words] of [['en', 'not the current announcements of the official site'], ['ja', '公式サイトの現在の告知ではありません']] as const) {
			expect((await list('G15', 'announcements', locale)).text).toContain(words);
			const { text } = await record('G15', '19', locale);
			expect(text).toContain(words);
			const own = MESSAGES[locale];
			// Only of an announcement with such a number, on its page and in the list.
			expect(text).not.toContain(own.guidance.numberNotRead);
			expect((await record('G15', '20', locale)).text).toContain(own.guidance.numberNotRead);
			expect((await list('G15', 'announcements', locale)).text.split(own.guidance.numberNotRead)).toHaveLength(2);
			// Region, period and whether it is shown now, in one sentence and without empty headings.
			expect(text).toContain(own.guidance.announcements);
			expect(own.guidance.announcements).toMatch(locale === 'en' ? /region or whether.*period is not confirmed/ : /地域と、現在表示.*期間は未確認/);
		}
	});

	it('a title with a gap is a template, and the announcement is called by its number', async () => {
		const { text, page, record: announcement } = await record('G15', '20');
		expect(page.nameOf(announcement)).toBe('Announcement 20');
		expect(text).toMatch(/News from \[ ?filled in by the game ?\]/);
		expect(text).not.toMatch(/[{}]/);
	});

	it('what holds for a whole list is said once, and each row keeps a mark', async () => {
		const { text } = await list('G10', 'tournaments');
		const { reason, mark } = MESSAGES.en.systems;
		expect(text.split(reason.final_ranking_not_read)).toHaveLength(2);
		expect(text.split(`(${mark.candidate})`).length).toBeGreaterThan(4);
	});

	it('checks of the client are no rules, and ones that nobody read are not called missing', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const own = messagesFor(locale).messages;
			const { text, page, record: contest } = await record('G10', '16', locale);
			expect(text).toContain(own.guidance.checkStart(own.guidance.length(2700)));
			expect(text).toContain(own.guidance.checkBetter.lower);
			expect(text).toContain(own.guidance.checksNote);
			const notRead = await render('GuidanceRecord', { record: { ...contest, entryChecks: null }, page });
			expect(notRead.text).toContain(own.guidance.checksNotRead);
			expect(notRead.text).not.toContain(own.guidance.checksNote);
			const older = await render('GuidanceRecord', { record: { ...contest, entryChecks: undefined }, page });
			expect(older.text).toContain(own.questMap.notInRelease(own.guidance.checksTitle));
		}
		expect([45, 60, 2700, 3600, 18000].map(m.length)).toEqual(['45 seconds', '1 minute', '45 minutes', '1 hour', '5 hours']);
	});

	it('conditions of a tutorial say how far they were read', async () => {
		const { page, record: tutorial } = await record('G13', '18');
		const withState = (value: string, state = 'candidate') =>
			render('GuidanceRecord', { record: { ...tutorial, conditions: { state, value, reasons: [] } }, page });
		expect((await withState('tests_partly_read')).text).toContain(m.conditionsRead.tests_partly_read);
		expect((await withState('tests_read', 'confirmed_source')).text).toContain(m.conditionsRead.tests_read);
	});

	it('one text for several kinds of input is there once, and different ones stay apart', async () => {
		const { page, record: tutorial } = await record('G13', '18');
		if (tutorial.type !== 'tutorial') throw new Error('no tutorial');
		const texts = (['gamepad', 'keyboard', 'touch'] as const).map((input) => ({
			ref: { type: 'tutorial' as const, id: '18' },
			part: { kind: 'message' as const, position: 0 },
			field: `message_${input}` as const,
			text: input === 'touch' ? 'Tap to wave.' : 'Press to wave.',
			fallback: null
		}));
		const own = contextOf({ texts, templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, 'en');
		const one = { ...tutorial, texts: { ...tutorial.texts, value: [{ step: 0, messages: [{ position: 0, inputs: ['gamepad', 'keyboard', 'touch'] }] }] } };
		const { text } = await render('TutorialTexts', { record: one, page: own });
		expect(text).toContain('Controller / Keyboard and mouse Press to wave. Touch screen Tap to wave.');
		// A single step needs no number.
		expect(text).not.toContain(m.step(1));
		expect(page.locale).toBe('en');
	});

	it('our own words are not marked as words of the game, and those of the game have their language', async () => {
		const german = await list('G13', 'tutorials', 'de');
		expect(german.html).toMatch(/<a href="\/de\/guide\/help\/18">(<span lang="en">)?“(<\/span>)?<span lang="en">You can glide\.<\/span>(<span lang="en">)?” – Tutorial 18(<\/span>)?<\/a>/);
		expect(german.html).toMatch(/<span lang="en">You can glide\.<\/span>/);
	});

	it.each([
		['G10', 'tournaments'],
		['G11', 'landmarks'],
		['G13', 'tutorials'],
		['G15', 'announcements']
	] as const)('%s %s links each record and has headings without a gap', async (id, key) => {
		const { html } = await list(id, key);
		expect(html).toMatch(new RegExp(`href="/en/${view(id).path}/\\d+"`));
		const records = { G10: '16', G11: '15', G13: '18', G15: '19' };
		for (const own of [html, (await record(id, records[id])).html]) {
			const levels = [...own.matchAll(/<h(\d)/g)].map((h) => Number(h[1]));
			// A landmark has nothing to say under a heading of its own; the page has the first level.
			if (own === html) expect(levels.length).toBeGreaterThan(0);
			levels.reduce((above, level) => (expect(level).toBeLessThanOrEqual(above + 1), level), 1);
		}
	});
});
