import { LIMITS } from '../../src/lib/limits.ts';
import type { Counter } from '../../src/lib/server/callers.ts';

/** The rate limiting bindings as the local runtime of Cloudflare counts: exactly, in windows of the clock. */
export function counters(now: () => number = Date.now) {
	const calls: { binding: string; key: string }[] = [];
	const bindings = Object.fromEntries(
		Object.values(LIMITS).map(({ binding, limit, period }) => {
			const counts = new Map<string, number>();
			const counter: Counter = {
				limit: async ({ key }) => {
					calls.push({ binding, key });
					const at = `${Math.floor(now() / (period * 1000))} ${key}`;
					const count = counts.get(at) ?? 0;
					if (count >= limit) return { success: false };
					counts.set(at, count + 1);
					return { success: true };
				}
			};
			return [binding, counter];
		})
	);
	return { bindings, calls };
}
