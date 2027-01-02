/**
 * Pages are finished HTML with one style sheet: no script, no picture but the empty icon, no frame and
 * no request to anywhere. A page that needs more gets it for itself, not for all: see `OWN_RECORDS`.
 */
const POLICY = {
	'default-src': "'none'",
	'style-src': "'self'",
	// The place that stands behind a page.
	'img-src': "'self' data:",
	'form-action': "'self'",
	'base-uri': "'none'",
	'frame-ancestors': "'none'"
};

/**
 * Pages where the reader can note something or has boards. Their script is a file of this site. Four of them
 * may also ask for something, and only this site: that of an item for its model, the page of all records for the list of all names, that of the boards
 * for the same and for what is known about all items, and the search of the items for all of its results.
 */
const OWN_RECORDS: Record<string, Record<string, string>> = {
	// The living scene over the picture. It unpacks the colours of its models into addresses of the page itself.
	home: { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" },
	// The book of items: its lists, its boards and the models of its things.
	book: { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" },
	// With the pictures of its results.
	I01V: { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" },
	// Models and their colours, which the viewer unpacks into addresses of the page itself. Also on I04V.
	I02V: { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" },
	I04V: { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" },
	// The residents who answer, quests and their dialogues, the lists of the guide, the board for photos, and the search of the whole site. The next step comes without a new page, and it can be an item with its model: then these rules still hold.
	...Object.fromEntries(['search', 'I03V', ...Array.from({ length: 15 }, (_, i) => `G${String(i + 1).padStart(2, '0')}`), 'A01', 'C01', 'dialogue'].map((view) => [view, { 'script-src': "'self'", 'connect-src': "'self' blob:", 'img-src': "'self' data: blob:" }]))
};

/**
 * `view`: the name of the page from `viewName`. `dev`: the development server puts the styles into the page itself. `tag`: see `Answer` in answer.ts.
 */
export function setHeaders(headers: Headers, { dev, tag, view }: { dev: boolean; tag: string | null; view: string }): void {
	const policy = { ...POLICY, ...OWN_RECORDS[view], ...(dev && { 'style-src': "'self' 'unsafe-inline'" }) };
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
