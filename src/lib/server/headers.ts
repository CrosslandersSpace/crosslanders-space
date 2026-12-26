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

/** `dev`: the development server puts the styles into the page itself. */
export function setHeaders(headers: Headers, { dev }: { dev: boolean }): void {
	const policy = dev ? { ...POLICY, 'style-src': "'self' 'unsafe-inline'" } : POLICY;
	headers.set('content-security-policy', Object.entries(policy).map((rule) => rule.join(' ')).join('; '));
	headers.set('x-content-type-options', 'nosniff');
	// For browsers that do not know frame-ancestors.
	headers.set('x-frame-options', 'DENY');
	// The address of a search has the words of the reader.
	headers.set('referrer-policy', 'no-referrer');
	// Until the rules for a cache in the README are met. A withdrawn release has to be gone at once.
	headers.set('cache-control', 'no-store');
	// Internal shell: nothing here is approved for publication yet.
	headers.set('x-robots-tag', 'noindex, nofollow');
}
