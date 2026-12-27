/**
 * Pages are finished HTML with one style sheet: no script, no picture but the empty icon, no frame and
 * no request to anywhere. A page that needs more one day gets it for itself, not for all.
 */
const POLICY = {
	'default-src': "'none'",
	'style-src': "'self'",
	'img-src': 'data:',
	'form-action': "'self'",
	'base-uri': "'none'",
	'frame-ancestors': "'none'"
};

/**
 * `dev`: the development server puts the styles into the page itself. `tag`: see `Answer` in answer.ts.
 */
export function setHeaders(headers: Headers, { dev, tag }: { dev: boolean; tag: string | null }): void {
	const policy = dev ? { ...POLICY, 'style-src': "'self' 'unsafe-inline'" } : POLICY;
	headers.set('content-security-policy', Object.entries(policy).map((rule) => rule.join(' ')).join('; '));
	headers.set('x-content-type-options', 'nosniff');
	// For browsers that do not know frame-ancestors.
	headers.set('x-frame-options', 'DENY');
	// The address of a search has the words of the reader.
	headers.set('referrer-policy', 'no-referrer');
	// A withdrawn release has to be gone at once, so whoever keeps a page has to ask each time.
	headers.set('cache-control', tag ? 'no-cache' : 'no-store');
	if (tag) headers.set('etag', tag);
	else headers.delete('etag');
	// Internal shell: nothing here is approved for publication yet.
	headers.set('x-robots-tag', 'noindex, nofollow');
}
