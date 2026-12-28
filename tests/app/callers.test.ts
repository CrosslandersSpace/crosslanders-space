/** The limit for each caller: what it counts, for whom, and what a caller gets who has to wait. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { LIMITS } from '../../src/lib/limits.ts';
import { REFUSED } from '../../src/lib/messages-refused.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { callerOf, countIn, limitedAs, type Counter } from '../../src/lib/server/callers.ts';
import { openArticles, type ArticleStore } from '../../src/lib/server/editorial/stored.ts';
import { setHeaders } from '../../src/lib/server/headers.ts';
import { createStoreReader, sampleReader } from '../../src/lib/server/read-model/reader.ts';
import config from '../../cloudflare.config.ts';
import { invented, memoryPlace, publish, withdrawal } from '../fixtures/article-store.ts';
import { counters } from '../fixtures/counters.ts';
import { visit } from '../fixtures/visit.ts';

const [ANNA, BEN] = ['192.0.2.1', '192.0.2.2'];
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2030, 0, 7) }));
afterEach(() => vi.useRealTimers());

describe('what is counted', () => {
	const of = (address: string) => {
		const url = new URL(address, 'http://localhost');
		const [, locale, ...rest] = url.pathname.split('/');
		const path = rest.join('/');
		const route = ['names', 'found', 'search'].includes(path) ? `/[locale]/${path}` : path ? '/[locale]/[...path]' : '/[locale]';
		return limitedAs({ route, params: { locale: locale!, path }, url });
	};
	it.each([
		['/en/names', 'lists'],
		['/de/found', 'lists'],
		['/en/found?q=a', 'lists'],
		['/en/search?q=a', 'searches'],
		['/en/search?type=item&page=2', 'searches'],
		['/ja/items?q=a', 'searches'],
		['/en/items?category=rarity%3Ax', 'searches'],
		['/en/items?q=&method=craft', 'searches'],
		['/en/items?side=wall', 'searches'],
		['/en/items?dye=stated', 'searches'],
		['/en/items?order=name', 'searches'],
		// Nothing was searched for.
		['/en/search', null],
		['/en/search?q=&type=', null],
		['/en/items?q=&category=&method=', null],
		['/en/items?page=3&release=1', null],
		['/en/items/11?from=q%3Da', null],
		['/en/guide/people?q=a', null],
		['/xx/names', null]
	])('%s: %s', (address, as) => expect(of(address)).toBe(as));

	it('is no page that a link leads to: a program that follows them is not held up', () => {
		for (const { path } of VIEWS) for (const locale of LOCALES) expect(of(`/${locale}/${path.replace('[id]', '1')}`)).toBeNull();
	});
});

describe('a caller', () => {
	it('is a digest, and no part of the address is in it', async () => {
		const key = await callerOf(ANNA);
		expect(key).toMatch(/^[0-9a-f]{64}$/);
		expect(key).toBe(await callerOf(` ${ANNA} `));
		expect(key).not.toBe(await callerOf(BEN));
	});

	it('is a network of the newer addresses, because one device can have all of its addresses', async () => {
		const home = await callerOf('2001:db8:0:7::1');
		for (const same of ['2001:db8:0:7:abcd:1:2:3', '2001:DB8::7:0:0:0:9', '2001:0db8:0000:0007::ffff']) expect(await callerOf(same), same).toBe(home);
		for (const other of ['2001:db8:0:8::1', '2001:db8::1', '2001:db8:7::1']) expect(await callerOf(other), other).not.toBe(home);
		expect(await callerOf(`::ffff:${ANNA}`)).toBe(await callerOf(ANNA));
	});

	it('without an address shares one count with all others without one', async () => {
		expect(await callerOf(null)).toBe(await callerOf(''));
		expect(await callerOf(null)).not.toBe(await callerOf('::'));
	});
});

describe.each(['lists', 'searches'] as const)('the limit for %s', (as) => {
	const { limit, period } = LIMITS[as];

	it('is exact, for each caller alone, and over after its time', async () => {
		const { bindings } = counters();
		const [anna, ben] = [countIn(bindings, ANNA), countIn(bindings, BEN)];
		for (let i = 0; i < limit; i++) expect(await anna(as), String(i)).toBe(true);
		expect([await anna(as), await anna(as)]).toEqual([false, false]);
		for (let i = 0; i < limit; i++) expect(await ben(as), String(i)).toBe(true);
		expect(await ben(as)).toBe(false);
		vi.setSystemTime(Date.now() + period * 1000 - 1);
		expect(await anna(as)).toBe(false);
		vi.setSystemTime(Date.now() + 1);
		for (let i = 0; i < limit; i++) expect(await anna(as), String(i)).toBe(true);
		expect(await anna(as)).toBe(false);
	});

	it('takes nothing from the other one', async () => {
		const { bindings } = counters();
		const anna = countIn(bindings, ANNA);
		for (let i = 0; i <= limit; i++) await anna(as);
		expect(await anna(as === 'lists' ? 'searches' : 'lists')).toBe(true);
	});

	it('refuses nobody without a binding, and if the count fails', async () => {
		const failing: Counter = { limit: () => Promise.reject(new Error('private')) };
		for (const bindings of [{}, { [LIMITS[as].binding]: failing }]) for (let i = 0; i < limit + 5; i++) expect(await countIn(bindings, ANNA)(as)).toBe(true);
	});
});

describe('the configuration', () => {
	const env = (mode?: string) => (config({ mode }).worker as { env?: Record<string, { type: string; namespace?: string; simple?: object }> }).env ?? {};
	it('declares both limits for every site with a store, and none for the others', () => {
		for (const mode of ['store', 'store-kept']) {
			const declared = Object.entries(env(mode)).filter(([, { type }]) => type === 'rate-limit');
			expect(declared).toEqual(Object.values(LIMITS).map((l) => [l.binding, { type: 'rate-limit', namespace: l.namespace, simple: { limit: l.limit, period: l.period } }]));
			// The same number would be one count for both.
			expect(new Set(declared.map(([, { namespace }]) => namespace)).size).toBe(2);
		}
		expect([env(), env('production')]).toEqual([{}, {}]);
	});
	it('has periods that Cloudflare knows', () => {
		for (const { period } of Object.values(LIMITS)) expect([10, 60]).toContain(period);
	});
});

describe('a caller who has to wait', () => {
	const refused = async () => false;
	/** A store that counts how often it is asked. */
	const store = () => {
		const asked = { times: 0 };
		return { asked, reader: createStoreReader(() => (asked.times++, Promise.reject(new Error('private')))) };
	};

	it.each(LOCALES)('is told so in plain words in the language of the page: %s', async (locale) => {
		for (const address of [`/${locale}/search?q=a`, `/${locale}/items?q=a`]) {
			const { asked, reader } = store();
			const { status, headers, html, tag, records } = await visit(address, reader, { allowed: refused });
			expect([status, headers.get('retry-after'), tag]).toEqual([429, String(LIMITS.searches.period), null]);
			const { title, text } = REFUSED[locale];
			expect(html).toContain(title);
			expect(html).toContain(text(LIMITS.searches.period));
			expect(text(7)).toContain('7');
			// The frame knows no release, which is no reason to call the site a sample.
			for (const { sampleData } of [MESSAGES.en, MESSAGES.ja]) expect(html).not.toContain(sampleData);
			// It is no failure, and the store is not asked for anything.
			expect([records, asked.times]).toEqual([[], 0]);
		}
	});

	it('has words of its own in every language', () => {
		expect(Object.keys(REFUSED).sort()).toEqual([...LOCALES].sort());
		// Two kinds of Spanish have the same title.
		expect(new Set(Object.values(REFUSED).map((r) => r.text(10))).size).toBe(LOCALES.length);
	});

	it.each(['/en/names', '/en/found', '/ja/found?q=a'])('gets a short answer for the script: %s', async (address) => {
		const { asked, reader } = store();
		const answer = await visit(address, reader, { allowed: refused });
		expect([answer.status, answer.headers.get('retry-after'), answer.tag, answer.made, asked.times]).toEqual([429, '10', null, 0, 0]);
		expect(JSON.parse(answer.html)).toEqual({ message: 'too many requests' });
	});

	it('gets the same for the data of a page', async () => {
		const answer = await visit('/en/search?q=a', store().reader, { allowed: refused, data: true });
		expect([answer.status, answer.made, JSON.parse(answer.html)]).toEqual([429, 0, { message: 'too many requests' }]);
	});

	it('still gets every other page', async () => {
		const { bindings, calls } = counters();
		const allowed = countIn(bindings, ANNA);
		for (let i = 0; i <= LIMITS.lists.limit; i++) await visit('/en/names', sampleReader, { allowed });
		for (let i = 0; i <= LIMITS.searches.limit; i++) await visit('/en/search?q=a', sampleReader, { allowed });
		const before = calls.length;
		for (const address of ['/', '/en', '/en/items', '/en/items/1', '/en/items/collection', '/en/search', '/en/guide/quests'])
			expect((await visit(address, sampleReader, { allowed })).status, address).toBe(200);
		expect(calls.length).toBe(before);
		// What the count is given is no address.
		for (const { key } of calls) expect(key).toMatch(/^[0-9a-f]{64}$/);
	});

	it('still reads articles, whose answers are kept by nobody without a tag, an outage of them too', async () => {
		const place = await memoryPlace();
		let read = 0;
		const kept: ArticleStore = { read: () => (read++, place.store.read()) };
		const open = async (address: string) => {
			const got = await visit(address, sampleReader, { allowed: refused, articles: openArticles(kept) });
			setHeaders(got.headers, { dev: false, tag: got.tag, view: 'G01' });
			expect(got.headers.get('cache-control'), address).toBe('no-store');
			expect(got.headers.get('etag'), address).toBeNull();
			return got;
		};
		const GUIDE = '/en/guide/start?place=village';
		await publish(place, 'kept-one', invented(1, 'Kept sentence', ['ja', 'en']));
		const shown = await open(GUIDE);
		expect([shown.status, shown.html.includes('Kept sentence')]).toEqual([200, true]);
		await place.decide('kept-one', withdrawal(1));
		expect((await open(GUIDE)).html).not.toContain('Kept sentence');
		expect((await open('/en/guide/world?article=kept-one')).status).toBe(404);
		await place.lose();
		const lost = await open(GUIDE);
		expect(lost).toMatchObject({ status: 503, records: [{ failure: 'articles' }] });
		expect(lost.html).toContain(MESSAGES.en.articles.unreachable);
		// Who has to wait costs the store of the articles nothing either.
		read = 0;
		expect((await open('/en/search?q=a')).status).toBe(429);
		expect(read).toBe(0);
	});
});
