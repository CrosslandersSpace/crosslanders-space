import { describe, expect, it } from 'vitest';
import { GUIDE_PLACES, problemsOf, publishedOf, type Article, type Block, type GuideArticle, type WorldArticle } from '../../src/lib/contracts/articles.ts';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { factOf, fingerprintOf } from '../../src/lib/server/editorial/facts.ts';
import { blocksToReview } from '../../src/lib/server/editorial/show.ts';
import { sampleArticles, sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { createArticleSource, noArticles } from '../../src/lib/server/editorial/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en.articles;
const [garden, draft, tale] = sampleArticles as [GuideArticle, GuideArticle, WorldArticle];
const change = <A extends Article = GuideArticle>(over: (article: A) => void, from = garden as Article as A): A => {
	const copy = structuredClone(from);
	over(copy);
	return copy;
};
const readerOf = (projection: WebProjection): Reader => ({ read: (use) => use(createMemorySource(projection)), close: async () => {} });
/** The sample release with one quest changed. */
const withQuest = (id: string, over: Partial<WebQuest>): WebProjection => ({
	...sample,
	entities: sample.entities.map((e) => (e.type === 'quest' && e.id === id ? { ...e, ...over } : e))
});
const village = (articles: Article[], locale = 'en', reader = sampleReader) =>
	openPage(`/${locale}/guide/start?place=village`, reader, createArticleSource(articles, true));

describe('the beginner guide', () => {
	it('has its places in the decided order, also those without an article', async () => {
		const { body } = await openPage('/en/guide/start');
		const list = elements(body, 'ol')[0]!;
		const links = elements(list, 'a').map((a) => a.attributes.href).filter((h) => h?.includes('place='));
		expect(links).toEqual(GUIDE_PLACES.map((p) => `/en/guide/start?place=${p}`));
		expect(textOf(list).split(m.none)).toHaveLength(GUIDE_PLACES.length);
	});
	it('begins with the summary, and keeps the rest for the page of the place', async () => {
		const start = await openPage('/en/guide/start');
		expect(textOf(start.body)).toContain('This is a sample of an article. You can begin with Invented Seeds.');
		expect(JSON.stringify(start.data)).not.toContain('A sample text.');
		expect(textOf((await openPage('/en/guide/start?place=village')).body)).toContain('A sample text.');
	});
	it.each(['?place=other', '?place=', '?page=2'])('has no page for %s', async (query) => {
		expect((await openPage(`/en/guide/start${query}`)).status).toBe(404);
	});
	it('calls the sample a sample, and shows none beside a real release', async () => {
		expect(textOf((await openPage('/en/guide/start')).body)).toContain(m.sample);
		const real = await openPage('/en/guide/start', readerOf(sample));
		expect(textOf(real.body)).not.toContain('sample of an article');
		expect(textOf(elements(real.body, 'ol')[0]!).split(m.none)).toHaveLength(GUIDE_PLACES.length + 1);
		expect(await noArticles.articles('G01')).toEqual([]);
	});
	it('names things in the language of the reader and marks the language of every part', async () => {
		const { body } = await openPage('/de/guide/start?place=village');
		const paragraph = elements(body, 'p').find((p) => textOf(p).startsWith('A sample text.'))!;
		expect(elements(paragraph, 'span')[0]!.attributes.lang).toBe('en');
		expect(elements(paragraph, 'a').map((a) => a.attributes.href)).toEqual(['/de/items/1']);
	});
	it('says of a name that is not in the release that it is not confirmed', async () => {
		const text = textOf((await openPage('/ja/guide/start?place=village')).body);
		expect(text).toContain(`${MESSAGES.ja.gap.unresolved}は現在のデータにありません。`);
	});
});

describe('the approval', () => {
	it('decides whether anything of an article leaves the server', async () => {
		for (const address of ['/ja/guide/start', '/ja/guide/start?place=wilderness', '/de/guide/start?place=village']) {
			const { body, data } = await openPage(address);
			for (const words of ['下書きの見本', '未承認の文章', 'sample-draft', 'Entwurf', 'Ancien'])
				expect(textOf(body) + JSON.stringify(data), `${address} ${words}`).not.toContain(words);
		}
		for (const approval of ['draft', 'withdrawn'] as const) {
			// An approved translation does not stand in for an original that is not.
			const article = change((a) => (a.words[0]!.approval = approval));
			expect(publishedOf(article)).toBeNull();
			expect(textOf((await village([article])).body)).toContain(m.none);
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
		const { data, body } = await openPage(`/${locale}/guide/start?place=village`);
		const { places } = data.content as { places: { articles: { translation: string; lang: string }[] }[] };
		expect(places[0]!.articles[0]).toMatchObject({ translation: state, lang });
		const said = MESSAGES[locale === 'ja' ? 'ja' : 'en'].articles.translation[state](lang === 'ja' ? '日本語' : 'English');
		expect(textOf(body)).toContain(said);
	});
	it('falls back to the original where no translation is approved', async () => {
		const { body } = await village([change((a) => (a.words = a.words.slice(0, 1)))], 'de');
		expect(textOf(body)).toContain(m.translation.missing('日本語'));
		expect(textOf(body)).toContain('架空の庭の話');
	});
});

describe('the facts in an article', () => {
	it('come from the release of the page', async () => {
		const needs = (await openPage('/en/guide/start?place=village')).body;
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
			const { body, data } = await openPage(`/${locale}/guide/start?place=village`);
			expect(textOf(body)).toContain(MESSAGES[locale as 'ja'].articles.inReview.changed);
			expect(textOf(body)).toContain(MESSAGES[locale as 'ja'].articles.inReview.gone);
			expect(textOf(body) + JSON.stringify(data)).not.toMatch(/Nobody sees|この文章は表示されません/);
		}
		// The same words, while the fact is as it was.
		const text = textOf((await village([garden], 'en', readerOf(withQuest('81', { acceptCondition: 'not_read' })))).body);
		expect(text).toContain('Nobody sees this sentence.');
	});
	it('never turn a gap into "none"', async () => {
		const text = textOf((await openPage('/en/guide/start?place=village')).body);
		expect(text).toContain(`${m.field['quest.accept_condition']} ${m.noValue.unknown}`);
		const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '86')!;
		for (const completionRequires of [null, []]) expect(factOf({ ...quest, completionRequires }, 'quest.completion_requires')).toEqual({ state: 'not_given', value: null });
		// A list without the condition in it would look complete.
		const some = [{ stage: 0, target: { state: 'not_given' }, conditional: true, tags: null, quantity: { state: 'not_given' } }] as WebQuest['completionRequires'];
		expect(factOf({ ...quest, completionRequires: some }, 'quest.completion_requires').state).toBe('not_read');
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
		const reviewed = async (next: WebProjection) => (await blocksToReview([article], createMemorySource(next))).map((b) => b.because);
		expect(await reviewed(first)).toEqual([]);
		expect(await reviewed(release(7, { en: 'Wood', ja: '木材' }))).toEqual([]);
		expect(await reviewed(release(1, { en: 'Stone' }))).toEqual(['changed']);
		expect(await reviewed(release(1, { en: 'Wood' }, 'no'))).toEqual(['changed']);
		// Without the English word nobody can say that it is still the same.
		expect(await reviewed(release(1, { ja: '木' }))).toEqual(['changed']);
	});
	it('that no longer hold are listed for the editors', async () => {
		const found = await blocksToReview(await sampleArticleSource.articles('G01'), createMemorySource(sample));
		expect(found).toEqual([
			{ article: 'sample-garden', block: 'sample-garden-first', because: 'name_gone' },
			{ article: 'sample-garden', block: 'sample-garden-old', because: 'changed' },
			{ article: 'sample-garden', block: 'sample-garden-gone', because: 'gone' }
		]);
	});
});

describe('a connection that the editors state', () => {
	it('is called theirs and no condition', async () => {
		const text = textOf((await openPage('/en/guide/start?place=village')).body);
		expect(text).toContain(`${m.story} Invented Seeds → Invented Water ${m.storyNote}`);
	});
	it('is not said when one of the quests is gone', async () => {
		const without = { ...sample, entities: sample.entities.filter((e) => !(e.type === 'quest' && e.id === '82')) };
		expect(textOf((await village([garden], 'en', readerOf(without))).body)).not.toContain(m.story);
	});
});

describe('an article with a mistake', () => {
	const block = (a: Article, kind: Block['kind']) => a.sections.flatMap((s) => s.blocks).find((b) => b.kind === kind) as never;
	it('does not exist among the samples', () => {
		for (const article of [garden, draft, tale]) expect(problemsOf(article)).toEqual([]);
	});
	it.each<[string, (a: GuideArticle) => void]>([
		['id_used_twice', (a) => (a.sections[1]!.id = a.sections[0]!.id)],
		['invalid_id', (a) => (a.id = 'Not An ID')],
		['unknown_place', (a) => (a.place = 'moon' as never)],
		['unknown_block', (a) => (a.sections[0]!.blocks[0] = { id: 'x', kind: 'later' } as never)],
		['invalid_fact', (a) => ((block(a, 'fact') as { fact: { field: string } }).fact.field = 'quest.shortest_days')],
		['invalid_fact', (a) => ((block(a, 'fact') as { fact: { about: object } }).fact.about = { type: 'item', id: '1' })],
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
		expect(elements(body, 'b')).toEqual([]);
		expect(textOf(body)).toContain('bold');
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
		for (const address of ['/en/guide/world', at()]) expect(await sent(address)).not.toContain(person);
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
		const text = textOf((await openPage(at('sample-tale-two'))).body);
		const order = [w.howFar, 'Everybody can read this far.', 'The middle of the sample', 'The end of the sample'].map((part) => text.indexOf(part));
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
		expect(text).toContain(`is in it. ${w.unconfirmed}`);
		expect(text).toContain(w.storyNote);
		expect(text).toContain(w.orderUnconfirmed);
		expect(text).toContain(w.worldNote);
		expect(textOf((await openPage(at())).body)).not.toContain(w.unconfirmed);
		// Of the other article, whose editors are sure.
		expect(textOf((await openPage('/en/guide/start?place=village')).body)).not.toContain(w.orderUnconfirmed);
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
