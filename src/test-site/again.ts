/** Milliseconds before each new try: about 20 s in all. On some ways to the network a part of the connections is cut. */
export const PAUSES = [300, 700, 1500, 3000, 6000, 8500];

/**
 * Tries again when no answer came, which is a TypeError everywhere. An answer that is not the wanted one is another error
 * and stays one: asking again would not change it.
 */
export async function patiently<T>(task: () => Promise<T>, dropped: () => void = () => {}, pauses = PAUSES): Promise<T> {
	for (const pause of pauses) {
		try {
			return await task();
		} catch (error) {
			if (!(error instanceof TypeError)) throw error;
			dropped();
			await new Promise((resolve) => setTimeout(resolve, pause));
		}
	}
	return task();
}

/** The browser has service workers and does not let this page have one. */
export class Refused extends Error {}

/**
 * A browser that refuses and a connection that was cut give the same error. So the script itself is asked for: when it
 * comes, the way is open, and a browser that still fails, more than once, does not want to. `again`: told before each new try.
 */
export async function unlessRefused<T>(register: () => Promise<T>, scriptComes: () => Promise<unknown>, times = 3, again: () => void = () => {}): Promise<T> {
	for (let failed = 0; ; failed++) {
		try {
			return await register();
		} catch (error) {
			if (error instanceof DOMException && ['SecurityError', 'NotSupportedError', 'InvalidStateError'].includes(error.name)) throw new Refused();
			if (failed === times) throw new Refused();
			// Its error is the one that counts: without the script nothing is known about the browser.
			await scriptComes();
			again();
		}
	}
}
