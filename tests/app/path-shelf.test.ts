/** What the places of the first steps and of the world say on the front page. */
import { describe, expect, it } from 'vitest';
import type { Objective, Target, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { readFirstSteps } from '../../src/lib/server/editorial/first-steps.ts';
import { readStepShelf, readWorldShelf } from '../../src/lib/server/path-shelf.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const steps = (locale: 'en' | 'ja', reader: Reader = sampleReader) => reader.read((source) => readStepShelf(source, locale));
const world = (locale: 'en' | 'ja', articles = createArticleSource(sampleArticles, true)) => sampleReader.read((source) => readWorldShelf(source, articles, locale));
const text = (words: { text: string }[]) => words.map((w) => w.text).join('');
const path = () => sampleReader.read((source) => readFirstSteps(source, null));
const quest = (id: string, change: (q: WebQuest) => void) =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === 'quest' && e.id === id) change(e);
	});
const goal = (over: Partial<Objective>): Objective => ({
	position: 0, stage: 0, order: 0, kind: 'own_item', target: { state: 'not_given' }, targetTags: [], targetMatches: null, hintArgs: null, things: [], numbers: [], level: null, quantity: { state: 'given', value: 1200 }, ...over
});
const reed: Target = { state: 'resolved', ref: { type: 'item', id: '1' } };

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	it('the steps are those of the guide in its order, and each leads to the guide where it is next', async () => {
		const entries = (await path())!.parts.flatMap((p) => p.entries);
		const told = await steps(locale);
		expect(told).toHaveLength(entries.length);
		expect(told[0]!.page).toBe(`/${locale}/guide/start`);
		for (const { page } of told) expect((await openPage(page.split('#')[0]!)).status, page).toBe(200);
		const pages = told.slice(1).map((s) => s.page);
		expect(pages.every((p) => /\?after=[1-9][0-9]*#next$/.test(p))).toBe(true);
		const marked = (await path())!.parts.filter((p) => p.wait && p.entries.length > 0).length;
		expect(told.filter((s) => s.waits)).toHaveLength(marked);
	});
	it('a step says once what is needed, with its number, and leaves out what has no name', async () => {
		const first = (await path())!.parts.flatMap((p) => p.entries)[0]!.step!.ref.id;
		const with_ = async (...objectives: Objective[]) => (await steps(locale, quest(first, (q) => (q.objectives = objectives))))[0]!.needs.map(text);
		const [need, ...more] = await with_(goal({ target: reed, quantity: { state: 'given', value: 2 } }), goal({ position: 1, stage: 1, target: reed }));
		expect(more).toEqual([]);
		expect(need).toMatch(/\S ×?1[,.]?200/);
		expect(await with_(goal({}), goal({ position: 1, kind: 'talk', target: { state: 'resolved', ref: { type: 'character', id: '3' } } }))).toEqual([]);
		const [condition] = await with_(goal({ targetTags: [{ role: 'any', state: 'resolved', label: 2 }] }));
		expect(condition).toContain(MESSAGES[locale].condition);
	});
	it('without a guidance there is no step', async () => {
		const none = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'quest') e.guideSteps = null;
		});
		expect(await steps(locale, none)).toEqual([]);
	});
	it('an article gives its title and its first words, and nothing of its sections', async () => {
		const told = await world(locale);
		const all = sampleArticles.filter((a) => a.view === 'G14');
		expect(told.length).toBeGreaterThan(0);
		expect(told.length).toBeLessThanOrEqual(all.length);
		for (const { page, title, text: words } of told) {
			expect((await openPage(page)).status, page).toBe(200);
			expect([title.text, text(words)]).not.toContain('');
		}
		const inside = all.flatMap((a) => a.words.flatMap((w) => [...Object.values(w.titles), ...Object.values(w.steps ?? {})]));
		expect(inside.length).toBeGreaterThan(0);
		for (const words of inside) expect(JSON.stringify(told)).not.toContain(words);
		expect(await world(locale, noArticles)).toEqual([]);
	});
});
