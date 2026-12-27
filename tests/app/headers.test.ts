import { describe, expect, it } from 'vitest';
import { setHeaders } from '../../src/lib/server/headers';

const headersOf = (dev: boolean, headers = new Headers(), tag: string | null = null) => {
	setHeaders(headers, { dev, tag });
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
