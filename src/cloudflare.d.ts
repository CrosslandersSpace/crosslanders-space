/** Only what is used here. The adapter provides it; during development `waitUntil` does nothing. */
declare module 'cloudflare:workers' {
	export function waitUntil(promise: Promise<unknown>): void;
	/** The bindings that cloudflare.config.ts declares. */
	export const env: Record<string, unknown>;
}
