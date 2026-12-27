import type { NameIndex } from '../lib/contracts/names.ts';

/**
 * The names of everything a record can be about. The request and the answer are the same for every reader:
 * never ask for single things, and never let the request depend on what is noted.
 */
let known: Promise<NameIndex | null> | null = null;
export function loadNames(): Promise<NameIndex | null> {
	const language = document.documentElement.lang;
	known ??= fetch(`/${language}/names`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
		.then((answer) => (answer.ok ? (answer.json() as Promise<NameIndex>) : null))
		.catch(() => null)
		.then((index) => {
			// The next one may try again.
			if (!index) known = null;
			return index;
		});
	return known;
}
