/** Only what is used here. The adapter provides it; during development it does nothing. */
declare module 'cloudflare:workers' {
	export function waitUntil(promise: Promise<unknown>): void;
}
