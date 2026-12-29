/** The rules of the README for kept pages, each with real pages of a store. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { LIMITS } from '../../src/lib/limits.ts';
import { countIn } from '../../src/lib/server/callers.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { watched } from '../../src/lib/server/editorial/source.ts';
import { openArticles, type ArticleStore } from '../../src/lib/server/editorial/stored.ts';
import { answer, type Pages } from '../../src/lib/server/answer.ts';
import { readHealth } from '../../src/lib/server/health.ts';
import { createStoreReader, sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import type { ImportReport } from '../../tools/importer/import.ts';
import { approveRelease, loadRelease, publishRelease, readPointer, rollbackRelease, withdrawRelease } from '../../tools/importer/store.ts';
import { invented, memoryPlace, publish as publishArticle, withdrawal, type Place } from '../fixtures/article-store.ts';
import { as, asOwner, emptyDatabase, openDatabase, visitor, type TestDatabase } from '../fixtures/database.ts';
import { counters } from '../fixtures/counters.ts';
import { patchy } from '../fixtures/languages.ts';
import { memoryPages, visit, type Visit } from '../fixtures/visit.ts';

let db: TestDatabase;
beforeAll(async () => {
	db = await openDatabase();
}, 60_000);
beforeEach(() => emptyDatabase(db));
afterAll(() => db.close());

const ITEM = sample.entities.find((e) => e.type === 'item')!.id;
const PAGE = `/en/items/${ITEM}`;
const one: WebProjection = { ...sample, release: { gameVersion: '1.0' } };
const two: WebProjection = { ...one, release: { gameVersion: '2.0' }, texts: sample.texts.map((t) => ({ ...t, text: `New ${t.text}` })) };

let count = 0;
async function publish(projection: WebProjection): Promise<string> {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops]) projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = String(++count).padStart(64, '0');
	const report = {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
	await as(db, 'space_importer');
	const { release } = await loadRelease(db, { report, projection });
	await as(db, 'space_operator');
	await approveRelease(db, release);
	await publishRelease(db, release, (await readPointer(db, 'public')).generation);
	await asOwner(db);
	return release;
}
async function operate(task: () => Promise<unknown>): Promise<void> {
	await as(db, 'space_operator');
	await task();
	await asOwner(db);
}
const withdraw = (release: string) => operate(() => withdrawRelease(db, release, 'rights'));
const store = (between?: Parameters<typeof visitor>[1]) => createStoreReader(async () => visitor(db, between));
/** Names of the lists that a page links to. */
const readHtmlLinks = (html: string) => [...html.matchAll(/[?&;]list=([\w-]+)/g)].map((m) => m[1]!);
const ask = (address: string, options: Visit = {}) => visit(address, store(), options);

describe('a kept page', () => {
	it('is the page that was made, and is not made again', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const first = await ask(PAGE, { pages });
		const second = await ask(PAGE, { pages });
		expect([first.made, second.made, kept.size]).toEqual([1, 0, 1]);
		expect(first.status).toBe(200);
		expect(second).toMatchObject({ status: 200, html: first.html, tag: first.tag, records: [] });
		expect([...second.headers]).toEqual([...first.headers]);
		expect(second.html).toBe((await ask(PAGE)).html);
	});

	it('costs a caller nothing, and is there for one who has to wait', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		// All of it is one moment, however long the store takes.
		const { bindings, calls } = counters(() => 0);
		const allowed = countIn(bindings, '192.0.2.1');
		for (let i = 0; i < LIMITS.searches.limit; i++) expect((await ask('/en/search?q=a', { pages, allowed })).status).toBe(200);
		const refused = await ask('/en/search?q=a', { pages, allowed });
		expect(refused).toMatchObject({ status: 429, tag: null });
		// Neither the results nor the refusal were kept.
		expect(kept.size).toBe(0);
		const counted = calls.length;
		for (const address of [PAGE, '/en/items', '/en/search', '/en'])
			for (const made of [1, 0]) expect(await ask(address, { pages, allowed }), address).toMatchObject({ status: 200, made });
		const { tag } = await ask(PAGE, { pages, allowed });
		expect((await ask(PAGE, { pages, allowed, request: { headers: { 'if-none-match': tag! } } })).status).toBe(304);
		expect(calls.length).toBe(counted);
	});

	it('is one of its own for each language, list and page', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const addresses = ['/en', '/ja', '/en/search', '/en/items', '/ja/items', '/en/guide/quests', PAGE, PAGE.replace('/en', '/ja')];
		const fresh: string[] = [];
		for (const a of addresses) fresh.push((await ask(a)).html);
		for (const made of [1, 0])
			for (const [i, a] of addresses.entries()) expect(await ask(a, { pages }), a).toMatchObject({ made, html: fresh[i] });
		expect(kept.size).toBe(addresses.length);
		expect(new Set(kept.values()).size).toBe(addresses.length);
		// Nothing of the address or the release is in the key.
		for (const key of kept.keys()) expect(key).toMatch(/^[0-9a-f]{64}$/);
	});

	it('has what has no name, and nothing of what has a name that is not for readers', async () => {
		await publish({ ...patchy, release: { gameVersion: '1.0' } });
		const { pages, kept } = memoryPages();
		for (const [address, nameless, withheld] of [['/en/items', '/en/items/1?from=', '/en/items/40'], ['/en/guide/quests', '/en/guide/quests/88', '/en/guide/quests/41']] as const) {
			const first = await ask(address, { pages });
			const second = await ask(address, { pages });
			expect([first.made, second.made], address).toEqual([1, 0]);
			expect(second.html).toBe(first.html);
			expect(second.html).toContain(nameless);
			expect(second.html).not.toContain(withheld);
		}
		expect(kept.size).toBe(2);
	});

	it('of a list that is limited to a part is not the one of the whole list', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const currency = readHtmlLinks((await ask('/en/guide/economy')).html)[0]!;
		const limited = `/en/guide/economy?list=${currency}`;
		const whole = await ask('/en/guide/economy', { pages });
		const part = await ask(limited, { pages });
		expect([part.status, part.made, kept.size]).toEqual([200, 1, 2]);
		expect(part.html).not.toBe(whole.html);
		expect(await ask(limited, { pages })).toMatchObject({ made: 0, html: part.html });
	});

	it('has nothing to do with an address that says more, or the same in another way', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const others = [`${PAGE}?x=1`, `${PAGE}?page=1`, `${PAGE}?utm=a&utm=b`, `${PAGE}?release=1`];
		for (const a of others) {
			const made = await ask(a, { pages });
			expect([made.status, made.made, made.tag], a).toEqual([200, 1, null]);
		}
		expect(kept.size).toBe(0);
		await ask(PAGE, { pages });
		// Nor is the kept page the answer: what the address says besides may be a choice of the page.
		for (const a of others) expect(await ask(a, { pages }), a).toMatchObject({ made: 1, tag: null });
		expect(kept.size).toBe(1);
	});

	it('is never the answer to a choice of the quests or the guide', async () => {
		await publish(one);
		const { pages } = memoryPages();
		const giver = sample.entities.find((e) => e.type === 'character')!.id;
		for (const [path, choices] of [
			['/en/guide/quests', ['kind=campaign', `giver=${giver}`, 'linked=quest', 'linked=nothing', 'map=groups', 'map=groups&only=x']],
			['/en/guide/start', ['place=x', 'part=x', 'show=x', 'ask=x']],
			['/en/guide/world', ['show=x', 'ask=x']],
			['/en/community/questions', ['show=x', 'topic=x']]
		] as const) {
			await ask(path, { pages });
			expect((await ask(path, { pages })).made).toBe(0);
			for (const choice of choices) {
				const address = `${path}?${choice}`;
				const got = await ask(address, { pages });
				expect([got.made, got.tag], address).toEqual([1, null]);
				expect(got.html, address).toBe((await ask(address)).html);
			}
		}
	});

	it('of a step of a talk has an address of its own', async () => {
		await publish(one);
		for (const [path, steps] of [
			['/en/guide/start', ['show=next', 'show=places', 'show=more', 'ask=storm']],
			['/en/guide/world', ['ask=crosslands', 'show=people', 'show=ways']],
			['/en/community/questions', ['show=topics', 'topic=moving']]
		] as const) {
			const { pages, kept } = memoryPages();
			const first = await ask(path, { pages });
			for (const step of steps) {
				const address = `${path}?${step}`;
				const got = await ask(address, { pages });
				expect([got.status, got.made], address).toEqual([200, 1]);
				expect(got.html, address).toBe((await ask(address)).html);
				expect(got.html, address).not.toBe(first.html);
				expect(await ask(address, { pages }), address).toMatchObject({ made: 0, html: got.html });
			}
			expect(await ask(path, { pages })).toMatchObject({ made: 0, html: first.html });
			expect(kept.size, path).toBe(steps.length + 1);
		}
	});

	it('with a part of the story is never the answer to a reader who did not ask for it', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const articles = sampleArticleSource;
		const story = (await articles.articles('G14')).find((a) => a.steps.length > 1)!;
		const plain = `/en/guide/world?article=${story.id}`;
		const addresses = [...story.steps.map((s) => `${plain}&step=${s}`).reverse(), plain, '/en/guide/world'];
		const fresh = new Map<string, string>();
		for (const a of addresses) fresh.set(a, (await ask(a, { articles })).html);
		expect(new Set(fresh.values()).size).toBe(addresses.length);
		// The page that tells most is kept first.
		const tags: string[] = [];
		for (const made of [1, 0])
			for (const a of addresses) {
				const got = await ask(a, { pages, articles });
				expect(got, a).toMatchObject({ made, html: fresh.get(a) });
				tags.push(got.tag!);
			}
		expect(kept.size).toBe(addresses.length);
		// Nor may a browser go on showing the page with the story for the one without it.
		expect(new Set(tags).size).toBe(addresses.length);
		for (const tag of tags.slice(0, story.steps.length))
			expect((await ask(plain, { pages, articles, request: { headers: { 'if-none-match': tag } } })).status).toBe(200);
		// A step that is not there, or said twice.
		for (const more of ['&step=nothing', `&step=${story.steps[0]}&step=${story.steps[1]}`]) expect((await ask(plain + more, { pages, articles })).tag).toBeNull();
		expect(kept.size).toBe(addresses.length);
	});

	it('is never the answer to a way back or a condition of a list', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const paths = [PAGE, '/en/guide/crafting', '/en/guide/people', '/en/guide/tasks', '/en/guide/economy'];
		for (const path of paths) await ask(path, { pages });
		for (const path of paths)
			for (const more of [`from=${encodeURIComponent('items?q=lamp')}`, 'from=x', 'kind=role:gifts', 'kind=x', 'by=name'])
				expect(await ask(`${path}?${more}`, { pages }), `${path} ${more}`).toMatchObject({ made: 1, tag: null });
		expect(kept.size).toBe(paths.length);
	});

	it('is not made for a list that a view does not have, in any view', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		for (const { path, entityId } of VIEWS)
			if (entityId !== 'required') expect((await ask(`/en/${path}?list=nothing`, { pages })).tag, path).toBeNull();
		for (const { type, id } of sample.entities) {
			const path = entityPath({ type, id }, 'en');
			if (path) expect((await ask(`${path}?list=nothing`, { pages }).catch(() => ({ tag: null }))).tag, path).toBeNull();
		}
		expect(kept.size).toBe(0);
	});

	it('has no article whose approval could be withdrawn without a new build', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		const outside = { ...sampleArticleSource, inBuild: false };
		for (let again = 0; again < 2; again++) expect(await ask('/en/guide/start', { pages, articles: outside })).toMatchObject({ status: 200, made: 1, tag: null });
		expect(kept.size).toBe(0);
		// Pages without articles do not care, and articles of the build go with the build.
		expect((await ask(PAGE, { pages, articles: outside })).tag).not.toBeNull();
		expect((await ask('/en/guide/start', { pages, articles: sampleArticleSource })).tag).not.toBeNull();
		expect(kept.size).toBe(2);
	});

	describe('with an article that is kept outside of the build', () => {
		const GUIDE = '/en/guide/start?place=village';
		let place: Place;
		beforeEach(async () => void (place = await memoryPlace()));
		const withArticles = (address: string, options: Visit = {}, from: ArticleStore = place.store) => ask(address, { articles: openArticles(from), ...options });

		it('is there again as long as readers would see the same, and never after a withdrawal', async () => {
			await publish(one);
			const { pages, kept } = memoryPages();
			await publishArticle(place, 'kept-one', invented(1, 'Kept sentence', ['ja', 'en']));
			const first = await withArticles(GUIDE, { pages });
			expect(first).toMatchObject({ status: 200, made: 1 });
			expect(first.html).toContain('Kept sentence (en)');
			const again = { pages, request: { headers: { 'if-none-match': first.tag! } } };
			expect(await withArticles(GUIDE, { pages })).toMatchObject({ made: 0, html: first.html, tag: first.tag });
			expect((await withArticles(GUIDE, again)).status).toBe(304);
			// A draft is nothing that a page could show.
			await place.keep('kept-one', invented(2, 'Later'));
			expect((await withArticles(GUIDE, { pages })).made).toBe(0);
			await place.decide('kept-one', withdrawal(1, 'en'));
			const without = await withArticles(GUIDE, again);
			expect(without).toMatchObject({ status: 200, made: 1 });
			expect(without.html).toContain('Kept sentence (ja)');
			await place.decide('kept-one', withdrawal(1));
			const gone = await withArticles(GUIDE, again);
			expect(gone).toMatchObject({ status: 200, made: 1 });
			expect(gone.html).not.toContain('Kept sentence');
			expect(kept.size).toBe(3);
		});
		it('is not sent if the article was withdrawn while it was fetched', async () => {
			await publish(one);
			const { pages } = memoryPages();
			await publishArticle(place, 'kept-one', invented(1, 'Kept sentence', ['ja', 'en']));
			await withArticles(GUIDE, { pages });
			const slow = { ...pages, get: async (key: string) => (await place.decide('kept-one', withdrawal(1)), pages.get(key)) };
			const got = await withArticles(GUIDE, { pages: slow });
			expect(got).toMatchObject({ status: 200, made: 1, tag: null });
			expect(got.html).not.toContain('Kept sentence');
		});
		it('is no answer while the articles cannot be reached, and other pages go on', async () => {
			await publish(one);
			const { pages, kept } = memoryPages();
			await publishArticle(place, 'kept-one', invented(1, 'Kept sentence', ['ja', 'en']));
			await withArticles(GUIDE, { pages });
			await place.lose();
			const lost = await withArticles(GUIDE, { pages });
			expect(lost).toMatchObject({ status: 503, tag: null, records: [{ failure: 'articles', status: 503, view: 'G01', code: null, place: null }] });
			expect(lost.html).toContain(MESSAGES.en.articles.unreachable);
			expect(lost.html).not.toContain('Kept sentence');
			// Lost while the kept page was fetched.
			await place.mend();
			const slow = { ...pages, get: async (key: string) => (await place.lose(), pages.get(key)) };
			expect((await withArticles(GUIDE, { pages: slow })).status).toBe(503);
			expect(await withArticles(PAGE, { pages })).toMatchObject({ status: 200, records: [] });
			expect(kept.size).toBe(2);
		});
		it('asks for the articles only on the pages that show them', async () => {
			await publish(one);
			const { pages } = memoryPages();
			let read = 0;
			const counted: ArticleStore = { read: () => (read++, place.store.read()) };
			for (const [address, times] of [[PAGE, 0], ['/en/guide/quests', 0], [GUIDE, 1], ['/en/guide/world', 1]] as const) {
				read = 0;
				await withArticles(address, { pages }, counted);
				expect(read, address).toBe(times);
			}
			read = 0;
			await withArticles(GUIDE, {}, counted);
			expect(read).toBe(1);
		});
		it('is not kept for a page that is not known to show articles', async () => {
			await publish(one);
			const { pages, kept } = memoryPages();
			const articles = watched(openArticles(place.store));
			const make = async () => (await articles.articles('G01'), new Response('x', { headers: { 'content-type': 'text/html' } }));
			const { response, tag } = await answer(
				{ request: new Request(`http://localhost${PAGE}`), url: new URL(PAGE, 'http://localhost'), params: { locale: 'en', path: PAGE.slice(4) }, route: '/[locale]/[...path]', data: false },
				make,
				{ reader: store(), allowed: async () => true, refuse: () => {}, pages, build: 'b', articles, later: () => {}, record: () => {}, broken: () => null }
			);
			expect([response.status, tag, kept.size]).toEqual([200, null, 0]);
		});
	});

	it('is never one of a search', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		// The same pages without a search are kept, and must not be the answer to one.
		for (const path of ['/en/items', '/en/search', PAGE]) await ask(path, { pages });
		expect(kept.size).toBe(3);
		for (const query of ['q=a', 'q=', 'category=theme:x', 'method=craft', 'side=wall', 'dye=stated', 'order=name', 'q=a&page=1', 'type=item'])
			for (const path of ['/en/items', '/en/search', PAGE]) {
				const { tag, status, made } = await ask(`${path}?${query}`, { pages });
				expect([status, tag, made], `${path} ${query}`).toEqual([200, null, 1]);
			}
		expect(kept.size).toBe(3);
	});

	it('is only a complete one that was asked for in the usual way', async () => {
		await publish(one);
		const { pages, kept } = memoryPages();
		for (const address of ['/en/items/999999', '/en/nowhere', '/xx/items', '/en/items?page=99', '/en/items?page=x', `${PAGE}?list=nothing`, '/health'])
			expect(await ask(address, { pages, ...(address === '/health' && { make: async () => new Response('{}') }) }), address).toMatchObject({ tag: null });
		for (const request of [{ method: 'HEAD' }, { method: 'POST' }]) expect((await ask(PAGE, { pages, request })).tag).toBeNull();
		expect((await ask(PAGE, { pages, data: true })).tag).toBeNull();
		// A page that says something about itself, as one for a single reader would.
		for (const headers of [{ 'set-cookie': 'a=b' }, { 'cache-control': 'private' }, { vary: 'cookie' }] as Record<string, string>[])
			expect((await ask(PAGE, { pages, make: async () => new Response('x', { headers }) })).tag).toBeNull();
		for (const status of [201, 307, 500]) expect((await ask(PAGE, { pages, make: async () => new Response('x', { status }) })).tag).toBeNull();
		expect(kept.size).toBe(0);
		// The invented sample has no release.
		expect(await visit(PAGE, sampleReader, { pages })).toMatchObject({ status: 200, tag: null });
		expect(kept.size).toBe(0);
	});

	it('belongs to one build and one release, and is there again when the release is', async () => {
		const first = await publish(one);
		const { pages, kept } = memoryPages();
		const old = await ask(PAGE, { pages });
		expect((await ask(PAGE, { pages, build: 'build-2' })).made).toBe(1);
		await publish(two);
		const fresh = await ask(PAGE, { pages });
		expect(fresh.made).toBe(1);
		expect(fresh.html).toContain('New ');
		expect(fresh.html).not.toBe(old.html);
		expect(kept.size).toBe(3);
		await operate(async () => rollbackRelease(db, 'public', first, (await readPointer(db, 'public')).generation));
		expect(await ask(PAGE, { pages })).toMatchObject({ made: 0, html: old.html, tag: old.tag });
	});

	it('is another one in another store, although the numbers of its releases begin again', async () => {
		const { pages } = memoryPages();
		const first = await publish(one);
		await ask(PAGE, { pages });
		await emptyDatabase(db);
		expect(await publish(two)).toBe(first);
		expect(await ask(PAGE, { pages })).toMatchObject({ made: 1, html: expect.stringContaining('New ') });
	});

	it('of a list is not used for a list that began with another release', async () => {
		const release = await publish(one);
		const { pages, kept } = memoryPages();
		const other = `/en/items?release=${Number(release) + 1}`;
		for (const a of [other, '/en/items', other]) expect((await ask(a, { pages })).made).toBe(1);
		expect(kept.size).toBe(1);
	});

	it('is gone with its release at once, and does not stand in for a store that is down', async () => {
		const release = await publish(one);
		const { pages, kept } = memoryPages();
		await ask(PAGE, { pages });
		const down = () => createStoreReader(() => Promise.reject(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })));
		expect(await visit(PAGE, down(), { pages })).toMatchObject({ status: 503, tag: null, records: [{ failure: 'store_unreachable' }] });
		// The home page has its frame without data too. It is not complete.
		expect(await visit('/en', down(), { pages })).toMatchObject({ status: 200, tag: null, records: [{ failure: 'store_unreachable', status: 200 }] });
		await withdraw(release);
		expect(await ask(PAGE, { pages })).toMatchObject({ status: 503, tag: null, records: [{ failure: 'withdrawn' }] });
		expect((await visit(PAGE, down(), { pages })).status).toBe(503);
		expect(kept.size).toBe(1);
	});

	it.each([['made'], ['kept']])('is never of a release that was replaced or withdrawn while it was being %s', async (how) => {
		const wanted = new Map<string, string>();
		for (const p of [one, two]) {
			await emptyDatabase(db);
			await publish(p);
			wanted.set(p.release!.gameVersion!, (await ask(PAGE)).html);
		}
		for (const change of ['replaced', 'withdrawn']) {
			let steps = 1;
			for (let step = 0; step <= steps; step++) {
				await emptyDatabase(db);
				const release = await publish(one);
				const { pages, kept } = memoryPages();
				if (how === 'kept') await ask(PAGE, { pages });
				let n = 0;
				const got = await visit(
					PAGE,
					store(async () => {
						if (n++ !== step) return;
						if (change === 'replaced') await publish(two);
						else await withdraw(release);
					}),
					{ pages }
				);
				steps = Math.max(steps, n);
				const changed = n > step;
				const at = `${change} before statement ${step} of ${n}`;
				// The change was before the last question to the store, so the answer already knows it.
				const now = !changed ? wanted.get('1.0') : change === 'replaced' ? wanted.get('2.0') : null;
				if (now) expect(got.html, at).toBe(now);
				else expect(got.status, at).toBe(503);
				// Whatever is kept by now is right for its release.
				for (const page of kept.values()) expect([...wanted.values()], at).toContain((JSON.parse(page) as { html: string }).html);
				const again = await ask(PAGE, { pages });
				if (now) expect(again.html, at).toBe(now);
				else expect(again.status, at).toBe(503);
				// A page of the new release must not have been filed under the old one.
				if (change === 'replaced' && changed) {
					await operate(async () => rollbackRelease(db, 'public', release, (await readPointer(db, 'public')).generation));
					expect((await ask(PAGE, { pages })).html, at).toBe(wanted.get('1.0'));
				}
			}
			expect(steps).toBeGreaterThan(3);
		}
	}, 120_000);

	it('is not sent if its release is withdrawn while it is fetched', async () => {
		const release = await publish(one);
		const { pages } = memoryPages();
		await ask(PAGE, { pages });
		const slow: Pages = {
			...pages,
			get: async (key) => {
				// The request shares the connection, so its transaction is begun again as the visitor.
				await db.exec('rollback');
				await withdraw(release);
				await db.exec('begin; set local role anon');
				return pages.get(key);
			}
		};
		expect(await ask(PAGE, { pages: slow })).toMatchObject({ status: 503, tag: null });
	});
});

describe('a browser that has the page', () => {
	const asking = (tag: string): RequestInit => ({ headers: { 'if-none-match': tag } });

	it('is told that it is still good, only while the release is public', async () => {
		const release = await publish(one);
		const { pages } = memoryPages();
		const { tag } = await ask(PAGE, { pages });
		for (const sent of [tag!, `W/${tag}`, `"x", ${tag}`])
			expect(await ask(PAGE, { pages, request: asking(sent) })).toMatchObject({ status: 304, html: '', made: 0, tag });
		// Not another page, another build or another tag.
		expect((await ask('/en/items', { pages, request: asking(tag!) })).status).toBe(200);
		expect((await ask(PAGE, { pages, request: asking(tag!), build: 'build-2' })).status).toBe(200);
		expect((await ask(PAGE, { pages, request: asking('*') })).status).toBe(200);
		const next = await publish(two);
		expect(await ask(PAGE, { pages, request: asking(tag!) })).toMatchObject({ status: 200, html: expect.stringContaining('New ') });
		await withdraw(next);
		expect((await ask(PAGE, { pages, request: asking(tag!) })).status).toBe(503);
		await withdraw(release);
		expect((await ask(PAGE, { pages, request: asking(tag!) })).status).toBe(503);
	});
});

describe('without a place for pages, or with a broken one', () => {
	it('nothing is kept, and the store is asked exactly as often as the page needs', async () => {
		await publish(one);
		expect(await ask(PAGE)).toMatchObject({ status: 200, made: 1, tag: null });
	});

	it('every page is sent, and the failure is recorded', async () => {
		await publish(one);
		const fresh = await ask(PAGE);
		const never = () => new Promise<never>(() => {});
		const broken: Record<string, Pages> = {
			get: { get: () => Promise.reject(new Error('secret')), put: async () => {} },
			slow: { get: never, put: async () => {} },
			damaged: { get: async () => '{"html":', put: async () => {} },
			put: { get: async () => null, put: () => Promise.reject(new Error('secret')) },
			throws: {
				get: async () => null,
				put: () => {
					throw new Error('secret');
				}
			}
		};
		for (const [how, pages] of Object.entries(broken)) {
			const got = await ask(PAGE, { pages });
			expect([got.status, got.html], how).toEqual([200, fresh.html]);
			expect(got.records, how).toMatchObject([{ failure: 'cache', view: 'I02V', status: 200 }]);
			expect(JSON.stringify(got.records)).not.toContain('secret');
		}
	});
});

describe('the health answer', () => {
	const health = async (reader = store()) => {
		try {
			return await readHealth(reader);
		} finally {
			await reader.close();
		}
	};
	it('tells apart that nothing is published, that the store does not answer, and that all is fine', async () => {
		expect(await health()).toEqual({ state: 'no_published_release', release: null });
		const release = await publish(one);
		expect(await health()).toEqual({ state: 'fine', release });
		await withdraw(release);
		expect(await health()).toEqual({ state: 'no_published_release', release: null });
		const lost = Object.assign(new Error('password for morning at 10.0.0.1'), { code: 'ECONNREFUSED' });
		expect(await health(createStoreReader(() => Promise.reject(lost)))).toEqual({ state: 'store_not_reachable', release: null });
		expect(await readHealth(sampleReader)).toEqual({ state: 'sample', release: null });
	});
});
