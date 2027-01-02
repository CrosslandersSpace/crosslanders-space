import { describe, expect, it } from 'vitest';
import { GUIDE_SUBJECTS, problemsOf, publishedOf, type Article, type Block, type GuideArticle, type Source, type SourceField, type WorldArticle } from '../../src/lib/contracts/articles.ts';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { EntityRef, Slot, Target, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { factOf, fingerprintOf, type GameTexts } from '../../src/lib/server/editorial/facts.ts';
import { blocksToReview, seenIn } from '../../src/lib/server/editorial/show.ts';
import { sampleArticles, sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { FACT_CHANGES, judge, seenOf, wantedOf } from '../fixtures/fact-changes.ts';
import { leadsTo, openPage } from '../fixtures/pages.ts';
import { TALK } from '../../src/lib/waystation/talk.ts';

const m = MESSAGES.en.articles;
const [garden, draft, tale] = sampleArticles as [GuideArticle, GuideArticle, WorldArticle];
const change = <A extends Article = GuideArticle>(over: (article: A) => void, from = garden as Article as A): A => {
	const copy = structuredClone(from);
	over(copy);
	return copy;
};
const readerOf = (projection: WebProjection): Reader => ({ read: (use) => use(createMemorySource(projection)), close: async () => {} });
const noTexts: GameTexts = async () => null;
/** The sample release with one quest changed. */
const withQuest = (id: string, over: Partial<WebQuest>): WebProjection => ({
	...sample,
	entities: sample.entities.map((e) => (e.type === 'quest' && e.id === id ? { ...e, ...over } : e))
});
const village = (articles: Article[], locale = 'en', reader = sampleReader) =>
	openPage(`/${locale}/guide/start?ask=friendship`, reader, createArticleSource(articles, true));

describe('the beginner guide', () => {
	it('has one question for each mechanism, each with an answer of its own, and no order to follow', async () => {
		for (const locale of ['ja', 'en'] as const) {
			const { body } = await openPage(`/${locale}/guide/start`);
			const asks = elements(body, 'nav').flatMap((n) => elements(n, 'a')).map((a) => a.attributes.href).filter((h) => h?.includes('ask='));
			expect(asks).toEqual([...GUIDE_SUBJECTS, 'stuck'].map((s) => `/${locale}/guide/start?ask=${s}`));
			for (const { id, ask, answer } of TALK.start.asks!) {
				const page = await openPage(`/${locale}/guide/start?ask=${id}`, readerOf(sample));
				expect(page.title).toContain(ask[locale]);
				// Without an article the resident has the answer.
				expect(textOf(page.body)).toContain(answer[locale]);
				// Nothing sends anybody from one quest to the next, or counts days.
				expect(answer[locale] + ask[locale]).not.toMatch(/次は|次に進|最短|\d+日目|next quest|shortest|day \d/i);
			}
		}
	});
	it('leads only to lists and pages that are there', async () => {
		// The sample has no clothes and no dyes, and a list of a kind that a release does not have is none.
		const [first] = sample.entities.filter((e) => e.type === 'item');
		const more = [{ id: '901', kind: 'clothes' }, { id: '902', kind: 'dye' }] as const;
		const data = readerOf({
			...sample,
			entities: [...sample.entities, ...more.map((over) => ({ ...first!, ...over }))],
			texts: [...sample.texts, ...more.map(({ id }) => ({ ref: { type: 'item' as const, id }, part: null, field: 'name' as const, locale: 'en' as const, text: `Sample ${id}` }))]
		});
		for (const { id } of TALK.start.asks!) {
			const { body } = await openPage(`/en/guide/start?ask=${id}`);
			const links = elements(body, 'ul').filter((u) => u.attributes.class?.split(' ').includes('ways')).flatMap((u) => elements(u, 'a')).map((a) => a.attributes.href!);
			expect(links.length, id).toBeGreaterThan(0);
			for (const href of links) {
				const { status, body: list } = await openPage(href, data);
				expect([href, status]).toEqual([href, 200]);
				expect(textOf(list), href).not.toContain(MESSAGES.en.search.ignored);
			}
		}
	});
	it('keeps the addresses that it had', async () => {
		for (const [old, now] of [['place=arrival', 'gathering'], ['place=village', 'friendship'], ['ask=storm', 'wilds'], ['ask=daily', 'renewal']])
			expect(await leadsTo(`/en/guide/start?${old}`), old).toEqual([308, `/en/guide/start?ask=${now}`]);
		expect(await leadsTo('/en/guide/start?show=places')).toEqual([308, '/en/guide/start']);
	});
	it('begins an answer with the summary, and tells nothing of it before', async () => {
		const start = await openPage('/en/guide/start');
		const told = textOf((await openPage('/en/guide/start?ask=friendship')).body);
		expect(told).toContain('This is a sample of an article. You can begin with Invented Seeds.');
		expect(told.indexOf('This is a sample of an article.')).toBeLessThan(told.indexOf('A sample text.'));
		expect(JSON.stringify(start.data)).not.toContain('A sample text.');
		expect(textOf((await openPage('/en/guide/start?ask=friendship')).body)).toContain('A sample text.');
	});
	it.each(['?place=other', '?place=', '?ask=other', '?ask=', '?show=lists&ask=home', '?page=2'])('has no page for %s', async (query) => {
		expect((await openPage(`/en/guide/start${query}`)).status).toBe(404);
	});
	it('calls the sample a sample, and shows none beside a real release', async () => {
		expect(textOf((await openPage('/en/guide/start')).body)).toContain(m.sample);
		const real = await openPage('/en/guide/start', readerOf(sample));
		expect(textOf(real.body)).not.toContain('sample of an article');
		expect(textOf(real.body)).not.toContain(m.none);
		expect(elements(real.body, 'a').map((a) => a.attributes.href)).not.toContain('/en/guide/start?show=places');
		expect(await noArticles.articles('G01')).toEqual([]);
	});
	it.each(['en', 'ja'] as const)('leads to lists that are narrowed already, also without an article (%s)', async (locale) => {
		// With a main quest and a text for touch screens, which the sample does not have.
		const release = JSON.stringify(withQuest('5', { questKind: 'campaign' }));
		expect(release).toContain('"inputs":["gamepad","keyboard"]');
		const reader = readerOf(JSON.parse(release.replace('"inputs":["gamepad","keyboard"]', '"inputs":["gamepad","keyboard","touch"]')) as WebProjection);
		const { body } = await openPage(`/${locale}/guide/start?show=lists`, reader);
		const w = MESSAGES[locale].articles.ways;
		const below = elements(body, 'div').find((d) => /\bbelow\b/.test(d.attributes.class ?? ''))!;
		const listed = elements(below, 'a').map((a) => a.attributes.href!);
		expect(listed).toHaveLength(14);
		// The first six are whole lists.
		const links = listed.slice(6);
		expect(links.filter((h) => h.endsWith('/quests?opens=all'))).toHaveLength(1);
		// What it says about the order is no claim about the game.
		expect(textOf(body)).toContain(w.note);
		for (const href of links) {
			const list = await openPage(href, reader);
			expect(list.status, href).toBe(200);
			expect(textOf(list.body), href).not.toContain(MESSAGES[locale].search.ignored);
		}
		const quests = links.filter((h) => /[?&](kind|unlock)=/.test(h) && h.includes('/quests'));
		expect(quests).toHaveLength(3);
		const all = textOf(elements((await openPage(`/${locale}/guide/quests`, reader)).body, 'h2').find((h) => h.attributes.id === 'found')!);
		for (const href of quests) expect(textOf(elements((await openPage(href, reader)).body, 'h2').find((h) => h.attributes.id === 'found')!), href).not.toBe(all);
	});
	it('names things in the language of the reader and marks the language of every part', async () => {
		const { body } = await openPage('/de/guide/start?ask=friendship');
		const paragraph = elements(body, 'p').find((p) => textOf(p).startsWith('A sample text.'))!;
		expect(elements(paragraph, 'span')[0]!.attributes.lang).toBe('en');
		expect(elements(paragraph, 'a').map((a) => a.attributes.href)).toEqual(['/de/items/1']);
	});
	it('says of a name that is not in the release that it is not confirmed', async () => {
		const text = textOf((await openPage('/ja/guide/start?ask=friendship')).body);
		expect(text).toContain(`${MESSAGES.ja.gap.unresolved}は現在のデータにありません。`);
	});
});

describe('the approval', () => {
	it('decides whether anything of an article leaves the server', async () => {
		for (const address of ['/ja/guide/start', '/ja/guide/start?ask=wilds', '/de/guide/start?ask=friendship']) {
			const { body, data } = await openPage(address);
			for (const words of ['下書きの見本', '未承認の文章', 'sample-draft', 'Entwurf', 'Ancien'])
				expect(textOf(body) + JSON.stringify(data), `${address} ${words}`).not.toContain(words);
		}
		for (const approval of ['draft', 'withdrawn'] as const) {
			// An approved translation does not stand in for an original that is not.
			const article = change((a) => (a.words[0]!.approval = approval));
			expect(publishedOf(article)).toBeNull();
			expect(textOf((await village([article])).body)).not.toContain('This is a sample of an article.');
		}
	});
	it('is of one revision: words that were approved for another one are not shown', async () => {
		const article = change((a) => (a.revision = 3));
		expect(publishedOf(article)).toBeNull();
	});
	it.each([
		['ja', 'original', 'ja'],
		['en', 'translated', 'en'],
		['fr', 'outdated', 'en'],
		['de', 'missing', 'en']
	] as const)('is kept apart from the state of the translation (%s: %s)', async (locale, state, lang) => {
		const { data, body } = await openPage(`/${locale}/guide/start?ask=friendship`);
		const { articles } = data.content as { articles: { translation: string; lang: string }[] };
		expect(articles[0]).toMatchObject({ translation: state, lang });
		const said = messagesFor(locale).messages.articles.translation[state](lang === 'ja' ? '日本語' : 'English');
		// `textOf` has one plain space for every space, also for the one that French has before a colon.
		expect(textOf(body)).toContain(said.replace(/\s+/g, ' '));
	});
	it('falls back to the original where no translation is approved', async () => {
		const { body } = await village([change((a) => (a.words = a.words.slice(0, 1)))], 'de');
		expect(textOf(body)).toContain(messagesFor('de').messages.articles.translation.missing('日本語'));
		expect(textOf(body)).toContain('これは記事の見本です。');
	});
});

describe('the facts in an article', () => {
	it('come from the release of the page', async () => {
		const needs = (await openPage('/en/guide/start?ask=friendship')).body;
		expect(textOf(needs)).toContain(`${m.field['quest.completion_requires']} Invented Round`);
		const seeds = { state: 'resolved', ref: { type: 'quest', id: '82' } } as const;
		const changed = withQuest('86', { completionRequires: [{ stage: 0, target: seeds, conditional: false, tags: null, quantity: { state: 'given', value: 2 } }] });
		const text = textOf((await village([garden], 'en', readerOf(changed))).body);
		expect(text).toContain(`${m.field['quest.completion_requires']} Invented Water ×2`);
	});
	it('are not said any more when their state is another one', async () => {
		const text = textOf((await village([garden], 'en', readerOf(withQuest('86', { completionRequires: null })))).body);
		expect(text).toContain(m.inReview.changed);
		expect(text).not.toContain(m.field['quest.completion_requires']);
	});
	it('take the words with them that were written from them', async () => {
		for (const locale of ['ja', 'en']) {
			const { body, data } = await openPage(`/${locale}/guide/start?ask=friendship`);
			expect(textOf(body)).toContain(MESSAGES[locale as 'ja'].articles.inReview.changed);
			expect(textOf(body)).toContain(MESSAGES[locale as 'ja'].articles.inReview.gone);
			expect(textOf(body) + JSON.stringify(data)).not.toMatch(/Nobody sees|この文章は表示されません/);
		}
		// The same words, while the fact is as it was.
		const text = textOf((await village([garden], 'en', readerOf(withQuest('81', { acceptCondition: 'not_read' })))).body);
		expect(text).toContain('Nobody sees this sentence.');
	});
	it('never turn a gap into "none"', async () => {
		const text = textOf((await openPage('/en/guide/start?ask=friendship')).body);
		expect(text).toContain(`${m.field['quest.accept_condition']} ${m.noValue.unknown}`);
		const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '86')!;
		for (const completionRequires of [null, []]) expect(factOf({ ...quest, completionRequires }, 'quest.completion_requires')).toEqual({ state: 'not_given', value: null });
		// A list without the condition in it would look complete.
		const some = [{ stage: 0, target: { state: 'not_given' }, conditional: true, tags: null, quantity: { state: 'not_given' } }] as WebQuest['completionRequires'];
		expect(factOf({ ...quest, completionRequires: some }, 'quest.completion_requires').state).toBe('not_read');
	});
	it('say of an objective what it is and how far the quest log counts', async () => {
		const about = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.objectives.some((o) => o.required?.basis === 'client'))!;
		const article = change((a) => (a.sections[0]!.blocks[1] = { id: 'sample-garden-needs', kind: 'fact', fact: { about: { type: 'quest', id: about.id }, field: 'quest.objectives' }, seen: 'given' }));
		const counted = about.objectives.filter((o) => o.required && o.quantity.state !== 'given');
		expect(counted.length).toBeGreaterThan(0);
		for (const locale of ['en', 'ja'] as const) {
			const words = MESSAGES[locale];
			const rows = elements((await village([article], locale, readerOf(withQuest(about.id, { objectives: counted })))).body, 'li').map(textOf);
			for (const o of counted) {
				const row = rows.filter((r) => r.startsWith(`${words.objectiveKind[o.kind]}:`) && r.includes(words.countsTo(o.required!.value, o.required!.basis === 'files')));
				expect(row.length, o.kind).toBeGreaterThan(0);
				for (const r of row) expect(r).not.toContain(words.quantityUnknown);
			}
		}
	});
	it('are compared whatever the order of their fields', () => {
		const target = { state: 'resolved', ref: { type: 'item', id: '1' } } as const;
		const turned = { ref: { id: '1', type: 'item' }, state: 'resolved' } as const;
		const fact = (t: typeof target | typeof turned) => ({ state: 'given', value: { kind: 'targets', rows: [{ target: t, quantity: null }] } }) as const;
		expect(fingerprintOf(fact(target) as never, new Map())).toBe(fingerprintOf(fact(turned) as never, new Map()));
	});
	it('are the same in two releases if only the numbers of their labels are others', async () => {
		/** A release in which this label is the condition of a material, by its number, its words and its role. */
		const release = (label: number, texts: { [L in Locale]?: string }, role: 'all' | 'no' = 'all'): WebProjection => ({
			...sample,
			entities: sample.entities.map((e): WebProjection['entities'][number] =>
				e.type === 'recipe'
					? { ...e, options: [{ ...e.options[0]!, costs: [{ kind: 'condition', tags: [{ role, state: 'resolved', label }], matches: null, quantity: { state: 'not_given' } }] }] }
					: e
			),
			labels: [
				...(Object.entries(texts) as [Locale, string][]).map(([locale, text]) => ({ label, locale, text })),
				// The old number belongs to something else now.
				{ label: label === 1 ? 7 : 1, locale: 'en', text: 'Stone' }
			]
		});
		const recipe = sample.entities.find((e) => e.type === 'recipe')!;
		const about = { type: 'recipe', id: recipe.id } as const;
		const first = release(1, { en: 'Wood', ja: '木' });
		const seen = fingerprintOf(factOf(first.entities.find((e) => e.type === 'recipe')!, 'recipe.materials'), new Map([[1, 'Wood']]))!;
		const article = change((a) => {
			a.sections = [];
			a.summary = { id: 'written', kind: 'text', confirmed: true, rests: [{ fact: { about, field: 'recipe.materials' }, seen }] };
		});
		const reviewed = async (next: WebProjection) => (await blocksToReview([article], createMemorySource(next), noTexts)).map((b) => b.because);
		expect(await reviewed(first)).toEqual([]);
		expect(await reviewed(release(7, { en: 'Wood', ja: '木材' }))).toEqual([]);
		expect(await reviewed(release(1, { en: 'Stone' }))).toEqual(['changed']);
		expect(await reviewed(release(1, { en: 'Wood' }, 'no'))).toEqual(['changed']);
		// Without the English word nobody can say that it is still the same.
		expect(await reviewed(release(1, { ja: '木' }))).toEqual(['changed']);
	});
	it('that no longer hold are listed for the editors', async () => {
		const found = await blocksToReview(await sampleArticleSource.articles('G01'), createMemorySource(sample), noTexts);
		expect(found).toEqual([
			{ article: 'sample-garden', block: 'sample-garden-first', because: 'name_gone' },
			{ article: 'sample-garden', block: 'sample-garden-old', because: 'changed', sources: [{ source: 1, changed: ['state'], added: [] }] },
			{ article: 'sample-garden', block: 'sample-garden-gone', because: 'gone' }
		]);
	});
});

describe('what words were written from without showing it', () => {
	const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
	const pay = (value: number): Slot => ({ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: { state: 'given', value } });
	type Entity = WebProjection['entities'][number];
	const withEntity = <T extends Entity['type']>(type: T, over: (e: Extract<Entity, { type: T }>) => Partial<Entity>, id?: string): WebProjection => {
		const first = id ?? sample.entities.find((e) => e.type === type)!.id;
		return { ...sample, entities: sample.entities.map((e) => (e.type === type && e.id === first ? ({ ...e, ...over(e as never) } as Entity) : e)) };
	};
	const lantern = (costs: Slot[] | null, method: 'buy' | 'craft' = 'buy') =>
		withEntity('item', (e) => ({ acquisition: [{ ...e.acquisition[0]!, method, viaKind: 'merchant', via: to('character', '3'), match: 'item', level: null, quantity: { state: 'not_given' }, costs }] }), '2');
	const shop = (over: Partial<WebProjection['shops'][number]>): WebProjection => ({ ...sample, shops: [{ ...sample.shops[0]!, ...over }, ...sample.shops.slice(1)] });
	const without = (type: EntityRef['type'], id: string): WebProjection => ({ ...sample, entities: sample.entities.filter((e) => e.type !== type || e.id !== id) });

	/** An article written from this in the first release, as a reader of the second one gets it and as its editors do. */
	async function after(field: SourceField, about: EntityRef, first: WebProjection, next: WebProjection) {
		const [seen] = await seenIn(createMemorySource(first), noTexts, [{ fact: { about, field } }]);
		expect(seen).toContain('"given"');
		const article = change((a) => (a.sections[0]!.blocks[0] = { id: 'sample-garden-first', kind: 'text', confirmed: true, rests: [{ fact: { about, field }, seen: seen! }] }));
		expect(problemsOf(article)).toEqual([]);
		const shown = textOf((await village([article], 'en', readerOf(next))).body).includes('A sample text.');
		const review = (await blocksToReview([article], createMemorySource(next), noTexts)).find((b) => b.block === 'sample-garden-first');
		return { shown, because: review?.because === 'name_gone' ? null : (review?.because ?? null) };
	}
	const same = { shown: true, because: null };
	const changed = { shown: false, because: 'changed' };
	const gone = { shown: false, because: 'gone' };
	const ITEM: EntityRef = { type: 'item', id: '2' };
	const MERCHANT: EntityRef = { type: 'character', id: '3' };

	it('is a price, and nothing else of how to get the thing', async () => {
		const was = lantern([pay(50)]);
		expect(await after('item.prices', ITEM, was, was)).toEqual(same);
		expect(await after('item.prices', ITEM, was, lantern([pay(60)]))).toEqual(changed);
		expect(await after('item.prices', ITEM, was, lantern(null))).toEqual(changed);
		expect(await after('item.prices', ITEM, was, lantern([pay(50)], 'craft'))).toEqual(changed);
		const also = withEntity('item', () => {
			const [buy] = was.entities.flatMap((e) => (e.type === 'item' && e.id === '2' ? e.acquisition : []));
			return { acquisition: [{ ...buy!, method: 'craft' }, buy!] };
		}, '2');
		expect(await after('item.prices', ITEM, was, also)).toEqual(same);
		expect(await after('item.acquisition', ITEM, was, also)).toEqual(changed);
		expect(await after('item.prices', ITEM, was, without('item', '2'))).toEqual(gone);
	});
	it('is a shop with its goods, known by its merchant', async () => {
		const [offer] = sample.shops[0]!.stock;
		const more = { ...offer!, target: to('item', '1') };
		expect(await after('character.shop', MERCHANT, shop({ stock: [offer!, more] }), shop({ stock: [more, offer!] }))).toEqual(same);
		expect(await after('character.shop', MERCHANT, sample, shop({ stock: [offer!, more] }))).toEqual(changed);
		expect(await after('character.shop', MERCHANT, sample, shop({ stock: [{ ...offer!, costs: [pay(10)] }] }))).toEqual(changed);
		expect(await after('character.shop', MERCHANT, sample, { ...sample, shops: [] })).toEqual(changed);
		expect(await after('character.shop', MERCHANT, sample, without('character', '3'))).toEqual(gone);
	});
	it('is a reward', async () => {
		const quest: EntityRef = { type: 'quest', id: '81' };
		expect(await after('quest.rewards', quest, withQuest('81', { rewards: [[pay(1)], [pay(2)]] }), withQuest('81', { rewards: [[pay(2)], [pay(1)]] }))).toEqual(same);
		expect(await after('quest.rewards', quest, withQuest('81', { rewards: [[pay(1)]] }), withQuest('81', { rewards: [] }))).toEqual(changed);
		const levels = (rewards: Slot[]) => withEntity('progression', (e) => ({ levels: [{ ...e.levels[0]!, rewards }] }));
		const about: EntityRef = { type: 'progression', id: sample.entities.find((e) => e.type === 'progression')!.id };
		expect(await after('progression.rewards', about, levels([pay(1)]), levels([pay(1)]))).toEqual(same);
		expect(await after('progression.rewards', about, levels([pay(1)]), levels([pay(2)]))).toEqual(changed);
	});
	it('does not change with the things that meet the same condition, if that is described', async () => {
		const any = (matches: Target[], described = true): Slot => ({ kind: 'condition', tags: described ? [{ role: 'any', state: 'no_text', label: 1 }] : null, matches, quantity: { state: 'not_given' } });
		const words = [{ label: 1, locale: 'en' as const, text: 'Wood' }];
		const release = (slot: Slot) => ({ ...lantern([slot]), labels: words });
		expect(await after('item.prices', ITEM, release(any([])), release(any([to('item', '1')])))).toEqual(same);
		expect(await after('item.prices', ITEM, release(any([], false)), release(any([to('item', '1')], false)))).toEqual(changed);
	});

	// The same cases with a database are in pages.test.ts.
	it.each(FACT_CHANGES.map((c) => [c.name, c.field, c] as const))('is judged by what it said then: %s (%s)', async (_name, _field, c) => {
		const seen = await seenOf(createMemorySource(c.first), c);
		expect(seen).not.toBeNull();
		expect(await judge(createMemorySource(c.next), c, seen!)).toMatchObject(wantedOf(c));
		expect(await judge(createMemorySource(c.first), c, seen!)).toMatchObject({ because: null, at: [], shown: true });
	});
	it('is a changed one if it was no fingerprint', async () => {
		for (const seen of ['', 'null', '[]', 'x']) expect(await judge(createMemorySource(FACT_CHANGES[0]!.first), FACT_CHANGES[0]!, seen)).toMatchObject({ because: 'changed', shown: false });
	});
	it('is a text of the game, which only the editors can compare', async () => {
		const [before, now] = ['a'.repeat(64), 'b'.repeat(64)];
		const article = change((a) => {
			a.sections = [];
			a.summary = { id: 'written', kind: 'text', confirmed: true, rests: [
				{ fact: { about: { type: 'quest', id: '81' }, field: 'quest.accept_condition' }, seen: '{"state":"unknown","value":null}' },
				{ text: { key: 'IntTerm', locale: 'ja' }, seen: before }
			] };
			for (const w of a.words.slice(0, 2)) Object.assign(w, { titles: {}, texts: { written: ['Written from a text.'] } });
			a.words = a.words.slice(0, 2);
		});
		expect(problemsOf(article)).toEqual([]);
		const review = (texts: GameTexts, release = sample) => blocksToReview([article], createMemorySource(release), texts);
		const found = (because: string, sources: number[]) => [{ article: 'sample-garden', block: 'written', because, sources: sources.map((source) => ({ source, changed: [source === 1 ? 'state' : 'text'], added: [] })) }];
		expect(await review(async ({ key, locale }) => (key === 'IntTerm' && locale === 'ja' ? before : null))).toEqual([]);
		expect(await review(async () => now)).toEqual(found('text_changed', [2]));
		expect(await review(noTexts)).toEqual(found('text_gone', [2]));
		// What takes the part off the page comes first, and the list has all the reasons.
		expect(await review(async () => now, withQuest('81', { acceptCondition: 'not_read' }))).toEqual(found('changed', [1, 2]));
		const { body, data } = await village([article]);
		expect(textOf(body)).toContain('Written from a text.');
		expect(textOf(body) + JSON.stringify(data)).not.toMatch(/IntTerm|aaaaaaaa/);
	});
});

describe('a connection that the editors state', () => {
	it('is called theirs and no condition', async () => {
		const text = textOf((await openPage('/en/guide/start?ask=friendship')).body);
		expect(text).toContain(`${m.story} Invented Seeds → Invented Water ${m.storyNote}`);
	});
	it('is not said when one of the quests is gone', async () => {
		const without = { ...sample, entities: sample.entities.filter((e) => !(e.type === 'quest' && e.id === '82')) };
		expect(textOf((await village([garden], 'en', readerOf(without))).body)).not.toContain(m.story);
	});
});

describe('an article with a mistake', () => {
	const block = (a: Article, kind: Block['kind']) => a.sections.flatMap((s) => s.blocks).find((b) => b.kind === kind) as never;
	const rest = (a: GuideArticle, source: Source) => a.summary.rests.push(source);
	it('does not exist among the samples', () => {
		for (const article of [garden, draft, tale]) expect(problemsOf(article)).toEqual([]);
	});
	it.each<[string, (a: GuideArticle) => void]>([
		['id_used_twice', (a) => (a.sections[1]!.id = a.sections[0]!.id)],
		['invalid_id', (a) => (a.id = 'Not An ID')],
		['unknown_place', (a) => (a.subject = 'moon' as never)],
		['unknown_block', (a) => (a.sections[0]!.blocks[0] = { id: 'x', kind: 'later' } as never)],
		['invalid_fact', (a) => ((block(a, 'fact') as { fact: { field: string } }).fact.field = 'quest.shortest_days')],
		['invalid_fact', (a) => ((block(a, 'fact') as { fact: { about: object } }).fact.about = { type: 'item', id: '1' })],
		// A page has no words for these: only the words of a block can be written from them.
		['invalid_fact', (a) => ((block(a, 'fact') as { fact: object }).fact = { about: { type: 'item', id: '1' }, field: 'item.prices' })],
		['invalid_fact', (a) => rest(a, { fact: { about: { type: 'quest', id: '81' }, field: 'item.prices' }, seen: '' })],
		['invalid_text_source', (a) => rest(a, { text: { key: 'IntTerm', locale: 'ja' }, seen: 'The words themselves' })],
		['invalid_text_source', (a) => rest(a, { text: { key: 'IntTerm', locale: 'ja' }, seen: 'a'.repeat(64), words: 'The words themselves' } as never)],
		['invalid_text_source', (a) => rest(a, { text: { key: ' ', locale: 'ja' }, seen: 'a'.repeat(64) })],
		['invalid_text_source', (a) => rest(a, { text: { key: 'IntTerm', locale: 'xx' as never }, seen: 'a'.repeat(64) })],
		['invalid_connection', (a) => ((block(a, 'quest_connection') as { relation: string }).relation = 'acceptance_requires')],
		['invalid_connection', (a) => ((block(a, 'quest_connection') as { to: object }).to = { type: 'item', id: '1' })],
		['words_missing', (a) => delete a.words[1]!.texts['sample-garden-first']],
		['words_missing', (a) => (a.words[0]!.titles['sample-garden-steps'] = ' ')],
		['words_without_block', (a) => (a.words[0]!.texts.other = ['x'])],
		['invalid_term', (a) => a.words[0]!.texts['sample-garden-first']!.push({ term: { type: 'item', id: 'int_x' } })],
		['term_without_id', (a) => a.words[0]!.texts['sample-garden-first']!.push('[[Seeds]]')],
		['language_used_twice', (a) => a.words.push(a.words[0]!)]
	])('(%s) is not shown', async (code, over) => {
		const article = change(over);
		expect(problemsOf(article)).toContain(code);
		expect(await createArticleSource([article]).articles('G01')).toEqual([]);
	});
	it('has its markup shown as words', async () => {
		const { body } = await village([change((a) => (a.words[1]!.texts['sample-garden-first'] = ['<b>bold</b>']))]);
		// Wrongly measured before: the number beside a picture is such an element too, and no part of the article.
		expect(elements(body, 'b').filter((e) => textOf(e).includes('bold'))).toEqual([]);
		expect(textOf(body)).toContain('<b>bold</b>');
	});
});

describe('the world and the story', () => {
	const w = MESSAGES.en.articles;
	const at = (step?: string, locale = 'en') => `/${locale}/guide/world?article=sample-tale${step ? `&step=${step}` : ''}`;
	/** What each step brings, in both languages. */
	const PARTS = {
		'sample-tale-one': ['Only who chose the first half', 'The middle of the sample', '前半を選んだ人だけ', '見本の中ほど', 'sample-tale-middle', 'sample-tale-guess', 'sample-tale-on"'],
		'sample-tale-two': ['Only who chose all', 'The end of the sample', '最後まで選んだ人だけ', '見本の結び', 'sample-tale-end', 'sample-tale-last', 'sample-tale-who']
	};
	/** Everything that the server sends: the head, the text, every attribute, and the data of the page. */
	const sent = async (address: string) => {
		const { title, body, data } = await openPage(address);
		const attributes = (e: typeof body): string => JSON.stringify(e.attributes) + e.children.map((c) => ('attributes' in c ? attributes(c) : '')).join('');
		return title + textOf(body) + attributes(body) + JSON.stringify(data);
	};

	it.each(['en', 'ja', 'de'])('sends nothing of a step that was not chosen (%s)', async (locale) => {
		for (const [address, hidden] of [
			[`/${locale}/guide/world`, Object.values(PARTS).flat()],
			[at(undefined, locale), Object.values(PARTS).flat()],
			[at('sample-tale-one', locale), PARTS['sample-tale-two']]
		] as const) {
			const all = await sent(address);
			for (const part of hidden) expect(all, `${address} ${part}`).not.toContain(part);
		}
		const everything = await sent(at('sample-tale-two', locale));
		for (const ids of Object.values(PARTS)) for (const id of ids.slice(4)) expect(everything).toContain(id);
	});
	it('does not send the names in it either', async () => {
		const name = 'Sample Resident';
		const person = sample.texts.find((t) => t.ref.type === 'character' && t.ref.id === '3' && t.field === 'name' && t.locale === 'en')?.text ?? name;
		expect(await sent(at('sample-tale-one'))).toContain(person);
		expect(await sent(at())).not.toContain(person);
		// Who lives in the world stands there anyway, but not because of the article.
		const { topics } = (await openPage('/en/guide/world')).data.content as { topics: unknown };
		expect(JSON.stringify(topics)).not.toContain('"character"');
	});
	it('has nothing of an article in a search', async () => {
		for (const query of ['first half', 'middle of the sample', '前半', 'invented world', 'sample-tale']) {
			for (const path of ['search', 'items']) {
				const all = await sent(`/en/${path}?q=${encodeURIComponent(query)}`);
				for (const part of Object.values(PARTS).flat()) expect(all.replaceAll(query, '')).not.toContain(part);
				expect(all).not.toContain('article=sample-tale');
			}
		}
	});
	it('asks how far to go before anything of the story, and says that a step has the ones before it', async () => {
		// The story is not there before somebody has said how far.
		const before = textOf((await openPage(at())).body);
		expect([before.includes(w.howFar), before.includes('The middle of the sample')]).toEqual([true, false]);
		const text = textOf((await openPage(at('sample-tale-two'))).body);
		const order = ['Everybody can read this far.', 'The middle of the sample', 'The end of the sample'].map((part) => text.indexOf(part));
		expect(order.every((n, i) => n > (order[i - 1] ?? 0))).toBe(true);
		expect(text).toContain(w.howFarNote);
	});
	it('takes the steps from the article, however many there are', async () => {
		for (const n of [0, 1, 5]) {
			const steps = Array.from({ length: n }, (_, i) => `part-${i}`);
			const article = change<WorldArticle>((a) => {
				a.steps = steps;
				a.sections = steps.map((step) => ({ id: `in-${step}`, step, blocks: [{ id: `text-${step}`, kind: 'text', confirmed: true, rests: [] }] }));
				a.words = [{
					...a.words[0]!,
					titles: Object.fromEntries(steps.map((s) => [`in-${s}`, s])),
					steps: Object.fromEntries(steps.map((s) => [s, `Up to ${s}`])),
					texts: { 'sample-tale-summary': ['x'], ...Object.fromEntries(steps.map((s) => [`text-${s}`, [`Text of ${s}.`]])) }
				}];
			}, tale);
			expect(problemsOf(article)).toEqual([]);
			const open = (step?: string) => openPage(at(step), sampleReader, createArticleSource([article], true));
			expect(textOf((await open()).body).includes(w.howFar)).toBe(n > 0);
			for (const [i, step] of steps.entries())
				expect(textOf((await open(step)).body).match(/Text of part-\d/g)).toEqual(steps.slice(0, i + 1).map((s) => `Text of ${s}`));
		}
	});
	it('keeps the choice in the address of the other languages', async () => {
		const { body } = await openPage(at('sample-tale-one'));
		expect(elements(body, 'a').map((a) => a.attributes.href)).toContain(at('sample-tale-one', 'ja'));
	});
	it.each(['?article=none', '?article=sample-garden', '?article=', '?step=sample-tale-one', '?article=sample-tale&step=later', '?article=sample-tale&step=', '?article=sample-tale&page=2'])(
		'has no page for %s',
		async (query) => {
			expect((await openPage(`/en/guide/world${query}`)).status).toBe(404);
		}
	);
	it('answers for an article that is not approved as for none', async () => {
		const secret = change<WorldArticle>((a) => (a.words[0]!.approval = 'draft'), tale);
		const { status, body } = await openPage(at(), sampleReader, createArticleSource([secret]));
		expect(status).toBe(404);
		expect(textOf(body)).toBe(textOf((await openPage('/en/guide/world?article=none')).body));
	});
	it('says what is not confirmed, and that no order comes from the game', async () => {
		const text = textOf((await openPage(at('sample-tale-one'))).body);
		expect(text).toContain(`is in it.${MESSAGES.en.talk.maybe}`);
		expect(text).toContain(w.unconfirmed);
		expect(text).toContain(w.storyNote);
		expect(text).toContain(w.orderUnconfirmed);
		expect(text).toContain(w.worldNote);
		expect(textOf((await openPage(at())).body)).not.toContain(w.unconfirmed);
		// Of the other article, whose editors are sure.
		expect(textOf((await openPage('/en/guide/start?ask=friendship')).body)).not.toContain(w.orderUnconfirmed);
	});
	it('makes no connection of quests out of the data', async () => {
		const { articles, ...rest } = (await openPage('/en/guide/world', readerOf(sample))).data.content as { articles?: unknown; topics: { articles: unknown[] }[] };
		expect(articles).toBeUndefined();
		expect(rest.topics.flatMap((t) => t.articles)).toEqual([]);
	});
	it.each<[string, (a: WorldArticle) => void]>([
		['unknown_step', (a) => (a.sections[1]!.step = 'other')],
		['step_without_section', (a) => a.steps.push('more')],
		['id_used_twice', (a) => (a.steps[1] = a.steps[0]!)],
		['words_missing', (a) => delete a.words[0]!.steps!['sample-tale-one']],
		['unknown_place', (a) => (a.topic = 'endings' as never)],
		['not_said_whether_confirmed', (a) => delete (a.summary as { confirmed?: boolean }).confirmed]
	])('does not show an article with a mistake in its steps (%s)', async (code, over) => {
		const article = change<WorldArticle>(over, tale);
		expect(problemsOf(article)).toContain(code);
		expect(await createArticleSource([article]).articles('G14')).toEqual([]);
	});
	it('has no steps in the beginner guide', () => {
		expect(problemsOf(change((a) => (a.sections[0]!.step = 'one')))).toContain('unknown_step');
	});
});
