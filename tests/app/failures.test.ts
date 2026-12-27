import { describe, expect, it, vi } from 'vitest';
import { connectTo, NotConnected } from '../../src/lib/server/connect.ts';
import { FAILURES, failureOf, placeOf, writeRecord } from '../../src/lib/server/failures.ts';
import { viewName } from '../../src/lib/server/page-address.ts';
import { ReleaseChanged } from '../../src/lib/server/read-model/postgres.ts';
import { createStoreReader, sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { SourceUnavailable } from '../../src/lib/server/read-model/source.ts';
import { visit } from '../fixtures/visit.ts';

const FIELDS = ['event', 'at', 'view', 'release', 'status', 'failure', 'code', 'place', 'milliseconds'];
const failing = (error: unknown) => createStoreReader(() => Promise.reject(error));

describe('the class of a failure', () => {
	const of = (cause: unknown) => failureOf(new SourceUnavailable('failed', cause));
	const coded = (code: string, message = 'private') => Object.assign(new Error(message), { code });

	it.each([
		['ECONNREFUSED', 'store_unreachable'],
		['ENOTFOUND', 'store_unreachable'],
		['57P01', 'store_unreachable'],
		['53300', 'store_unreachable'],
		['08006', 'store_unreachable'],
		['ETIMEDOUT', 'store_timeout'],
		['57014', 'store_timeout'],
		['28P01', 'store_login'],
		['DEPTH_ZERO_SELF_SIGNED_CERT', 'store_login'],
		['42883', 'store_refused'],
		['42501', 'store_refused'],
		['XX000', 'store_refused']
	])('%s: %s', (code, failure) => expect(of(coded(code))).toEqual({ failure, code }));

	it('without a code', () => {
		expect(of(new Error('timeout expired'))).toEqual({ failure: 'store_timeout', code: null });
		expect(of(new Error('Query read timeout'))).toEqual({ failure: 'store_timeout', code: null });
		// As the Workers runtime has it: the reason is lost, and only the time is known.
		const terminated = new Error('Connection terminated unexpectedly');
		expect(of(terminated)).toEqual({ failure: 'store_unreachable', code: null });
		for (const cause of [terminated, new Error('private'), undefined]) {
			expect(of(new NotConnected(true, cause))).toEqual({ failure: 'store_timeout', code: null });
			expect(of(new NotConnected(false, cause))).toEqual({ failure: 'store_unreachable', code: null });
		}
		expect(of(new NotConnected(false, coded('28P01')))).toEqual({ failure: 'store_login', code: '28P01' });
		expect(of(new ReleaseChanged())).toEqual({ failure: 'release_changed', code: null });
		for (const cause of [undefined, null, 'text', new Error('private'), { code: 5 }]) expect(of(cause)).toEqual({ failure: 'store_failed', code: null });
		expect(failureOf(new SourceUnavailable('none'))).toEqual({ failure: 'no_release', code: null });
		expect(failureOf(new SourceUnavailable('withdrawn'))).toEqual({ failure: 'withdrawn', code: null });
	});

	it('never repeats a code that is not known', () => {
		for (const code of ['hunter2', 'SECRET', 'admin', '10.0.0.1', 'ECONNREFUSED 10.0.0.1:5432', 'AB12C'])
			expect(of(coded(code))).toEqual({ failure: 'store_failed', code: null });
	});
});

describe('the place of an error in the code', () => {
	it('is a file and a line, whatever the message says', () => {
		const error = new Error('lamp of anna\n    at secret (C:/anna/words.js:1:2)');
		expect(placeOf(error)).toMatch(/^failures\.test\.ts:\d+:\d+$/);
		error.stack = `Error: ${error.message}\n    at f (file:///C:/Users/anna/site/chunks/page-1.js:3:14)`;
		expect(placeOf(error)).toBe('page-1.js:3:14');
	});
	it('is left out when there is none', () => {
		const changed = new Error('x');
		changed.stack = 'words.js:1:2';
		for (const error of ['text', null, changed]) expect(placeOf(error)).toBeNull();
	});
});

describe('the record of a failed request', () => {
	const WORDS = ['hunter2', 'morning', 'lamp', 'anna', '203.0.113.7', 'Firefox', 'db.example', 'cookie-value', 'items/11', '987654321'];
	const request: RequestInit = {
		headers: {
			'user-agent': 'Firefox',
			'cf-connecting-ip': '203.0.113.7',
			'x-forwarded-for': '203.0.113.7',
			authorization: 'Bearer hunter2',
			cookie: 'session=cookie-value',
			referer: 'https://anna.example/lamp'
		}
	};
	const text = 'password "hunter2" for postgresql://morning:hunter2@db.example/lamp of anna at 203.0.113.7';
	const errors: unknown[] = [
		new Error(text),
		Object.assign(new Error(text), { code: '28P01', detail: text, hint: text, where: text, query: text }),
		Object.assign(new Error(text), { code: text, address: '203.0.113.7' }),
		Object.assign(new Error(text), { code: 'ECONNREFUSED', address: '203.0.113.7', hostname: 'db.example' }),
		text
	];
	const addresses = [
		'/en/search?q=lamp&type=anna',
		'/en/items?q=lamp&category=theme:anna&release=987654321',
		'/en/items/11?list=anna&session=hunter2',
		'/en?name=anna',
		'/lamp/anna',
		'/en/anna/lamp'
	];

	it('is one line with these fields and nothing of the reader or the connection', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		let n = 0;
		for (const error of errors)
			for (const address of addresses) {
				const { records, status } = await visit(address, failing(error), { request });
				// An address that leads nowhere is no failure, with or without a store.
				if (status === 404) {
					expect(records.length, address).toBeLessThanOrEqual(1);
				} else expect(records, address).toHaveLength(1);
				for (const record of records) {
					n++;
					writeRecord(record);
					expect(Object.keys(record)).toEqual(FIELDS);
					expect(FAILURES).toContain(record.failure);
					expect(record.view).toMatch(/^(start|home|search|health|unknown|[A-Z]\d\dV?)$/);
					expect(new Date(record.at).toISOString()).toBe(record.at);
				}
			}
		const lines = log.mock.calls;
		log.mockRestore();
		expect(n).toBeGreaterThan(20);
		expect(lines).toHaveLength(n);
		for (const line of lines) {
			expect(line).toHaveLength(1);
			expect(line[0]).not.toMatch(/\n/);
			for (const word of WORDS) expect(line[0]).not.toContain(word);
		}
	});

	it('is also there for an error in the code, which says only where', async () => {
		const made = await visit('/en/items/11', sampleReader, { make: async () => new Response('', { status: 500 }), broken: { place: 'page-1.js:3:14' } });
		expect(made.records).toMatchObject([{ failure: 'page', view: 'I02V', status: 500, place: 'page-1.js:3:14', release: null }]);
		expect((await visit('/en', sampleReader, { make: async () => new Response('', { status: 502 }) })).records).toMatchObject([{ failure: 'page', status: 502 }]);
	});

	it('is not there for a page that was sent, or an address that leads nowhere', async () => {
		for (const address of ['/en', '/en/items', '/en/items/999999', '/xx', '/en/nowhere']) expect((await visit(address, sampleReader)).records).toEqual([]);
	});

	it('of a real connection has no part of its address', async () => {
		const reader = createStoreReader(connectTo('postgresql://morning:hunter2@127.0.0.1:9/lamp'));
		const { records } = await visit('/en/items/11?x=anna', reader);
		expect(records).toMatchObject([{ failure: 'store_unreachable', code: 'ECONNREFUSED', view: 'I02V', status: 503 }]);
		for (const word of WORDS) expect(JSON.stringify(records)).not.toContain(word);
	}, 20_000);
});

describe('the name of a view', () => {
	it('is never a part of the address', () => {
		const of = (route: string | null, locale?: string, path?: string) =>
			viewName({ route, params: { ...(locale !== undefined && { locale }), ...(path !== undefined && { path }) }, url: new URL('http://localhost/') });
		expect([of('/'), of('/[locale]', 'en'), of('/[locale]/search', 'ja'), of('/[locale]/[...path]', 'en', 'items/11'), of('/health')]).toEqual([
			'start', 'home', 'search', 'I02V', 'health'
		]);
		for (const [route, locale, path] of [[null], ['/[locale]', 'anna'], ['/[locale]/[...path]', 'en', 'anna'], ['/[locale]/[...path]', 'anna', 'items']] as const)
			expect(of(route, locale, path)).toBe('unknown');
	});
});
