import { describe, expect, it } from 'vitest';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { setHeaders } from '../../src/lib/server/headers';

const headersOf = (dev: boolean, headers = new Headers(), tag: string | null = null, view = 'C02') => {
	setHeaders(headers, { dev, tag, view });
	return headers;
};

describe('the headers of every page', () => {
	it('allow no script and no frame, and keep the page out of caches and search engines', () => {
		const headers = headersOf(false);
		const policy = headers.get('content-security-policy')!;
		expect(policy).toMatch(/^default-src 'none';/);
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).not.toMatch(/script-src|unsafe|\*|https?:/);
		expect(headers.get('x-robots-tag')).toBe('noindex, nofollow');
		expect(headers.get('cache-control')).toBe('no-store');
		expect(headers.get('x-content-type-options')).toBe('nosniff');
		expect(headers.get('x-frame-options')).toBe('DENY');
		expect(headers.get('referrer-policy')).toBe('no-referrer');
	});

	it('allow a script of this site only where a page is a screen of the game or the reader can note something, and a request only for the names, the results, the next step and a model', () => {
		const rules = (view: string) => headersOf(false, new Headers(), null, view).get('content-security-policy')!.split('; ').filter((r) => /^(script|connect)-/.test(r));
		for (const { id } of VIEWS)
			expect(rules(id), id).toEqual(
				['C02', 'C03'].includes(id) ? [] : ["script-src 'self'", "connect-src 'self' blob:"]
			);
		// What it finds comes without a new page, and can be an item with its model.
		expect(rules('dialogue')).toEqual(["script-src 'self'", "connect-src 'self' blob:"]);
		expect(rules('search')).toEqual(["script-src 'self'", "connect-src 'self' blob:"]);
		for (const other of ['start', 'names', 'found', 'pieces', 'health', 'unknown']) expect(rules(other), other).toEqual([]);
	});

	it('let the book of items run its lists and show its models', () => {
		const rules = headersOf(false, new Headers(), null, 'book').get('content-security-policy')!.split('; ');
		expect(rules.filter((r) => /^(script|connect|img)-/.test(r)).sort()).toEqual(["connect-src 'self' blob:", "img-src 'self' data: blob:", "script-src 'self'"]);
	});

	it('let the front page fetch its scene, from this site only', () => {
		const rules = headersOf(false, new Headers(), null, 'home').get('content-security-policy')!.split('; ');
		expect(rules.filter((r) => /^(script|connect|img)-/.test(r)).sort()).toEqual(["connect-src 'self' blob:", "img-src 'self' data: blob:", "script-src 'self'"]);
	});

	it('replace what a page has set itself', () => {
		expect(headersOf(false, new Headers({ 'cache-control': 'public' })).get('cache-control')).toBe('no-store');
	});

	it('let a page with a tag be kept only by who asks again each time', () => {
		const kept = headersOf(false, new Headers({ etag: '"own"' }), '"tag"');
		expect([kept.get('cache-control'), kept.get('etag')]).toEqual(['no-cache', '"tag"']);
		// Without a tag of the release nothing can be compared.
		expect(headersOf(false, new Headers({ etag: '"own"' })).get('etag')).toBeNull();
	});

	it('allow the inline styles of the development server only there', () => {
		expect(headersOf(true).get('content-security-policy')).toContain("'unsafe-inline'");
	});
});
