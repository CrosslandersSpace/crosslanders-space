import { isLocale } from '../contracts/locales.ts';
import { resolveView } from '../contracts/views.ts';
import { LIMITS, type Limited } from '../limits.ts';
import type { Reader } from './read-model/reader.ts';

type Asked = { route: string | null; params: Partial<Record<string, string>>; url: URL };

/** Which count a request is on. null: none, as almost every page: lists without conditions, records, articles. */
export function limitedAs({ route, params, url }: Asked): Limited | null {
	if (!isLocale(params.locale)) return null;
	if (route === '/[locale]/names' || route === '/[locale]/found' || route === '/[locale]/pieces') return 'lists';
	// An empty value is what an untouched field sends.
	const has = (...names: string[]) => names.some((name) => url.searchParams.getAll(name).some((value) => value !== ''));
	if (route === '/[locale]/search') return has('q', 'type') ? 'searches' : null;
	// The leaves of a kind are like the pages of a list.
	if (route === '/[locale]/shelf/[place]') return params.place === 'items' && has('q') ? 'searches' : null;
	const items = route === '/[locale]/[...path]' && resolveView(params.path ?? '')?.view.id === 'I01V';
	return items && has('q', 'category', 'method', 'use', 'side', 'dye', 'order') ? 'searches' : null;
}

/** One home or phone usually has 64 bits of an IPv6 address to itself, and can take a new one for each call. */
function networkOf(address: string): string {
	if (!address.includes(':')) return address;
	// An IPv4 address in the form of the other.
	if (address.includes('.')) return address.slice(address.lastIndexOf(':') + 1);
	const [before, after] = address.split('::').map((part) => (part === '' ? [] : part.split(':'))) as [string[], string[]?];
	const groups = after ? [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0'), ...after] : before;
	return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}

/**
 * What stands for a caller in a count. There are no accounts and no cookies, so only the address of the connection
 * can tell two callers apart. It is not stored or logged here, and the count gets a digest instead of it. That is
 * no secret: who has the digest can try all addresses. It lives as long as the count.
 */
export async function callerOf(address: string | null): Promise<string> {
	// Without an address all share one count. Otherwise leaving it out would be the way around.
	const text = `crosslanders-space/caller ${address ? networkOf(address.trim()) : ''}`;
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The rate limiting binding of the Workers runtime. */
export type Counter = { limit(options: { key: string }): Promise<{ success: boolean }> };
export type Allowed = (as: Limited) => Promise<boolean>;

/** Counts one call. A build without the bindings has no limit, and a count that fails refuses nobody. */
export const countIn =
	(bindings: Partial<Record<string, unknown>>, address: string | null): Allowed =>
	async (as) => {
		const counter = bindings[LIMITS[as].binding] as Counter | undefined;
		if (!counter) return true;
		try {
			return (await counter.limit({ key: await callerOf(address) })).success;
		} catch {
			return true;
		}
	};

export class Refused extends Error {}
/** For the page that says so: it must not ask the store for anything, not even for the release in its frame. */
export const refusedReader: Reader = {
	read: () => Promise.reject(new Refused()),
	close: async () => {}
};
