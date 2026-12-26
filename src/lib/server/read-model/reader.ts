import { openPostgresSource, ReleaseChanged, type Connect, type OpenSource } from './postgres.ts';
import { sampleSource } from './read.ts';
import { SourceUnavailable, type PageSource } from './source.ts';
import type { CategoryCache } from './store-search.ts';

/** The data of one request. */
export interface Reader {
	/** Runs `use` with one release from beginning to end. Throws SourceUnavailable. */
	read<T>(use: (source: PageSource) => Promise<T>): Promise<T>;
	close(): Promise<void>;
}

export const sampleReader: Reader = {
	read: (use) => use(sampleSource),
	close: async () => {}
};

/**
 * Connects when something is read, and once for the whole request. `categories` may be shared by all
 * requests to the same store.
 */
export function createStoreReader(connect: Connect, categories: CategoryCache = {}): Reader {
	let current: Promise<OpenSource> | undefined;
	const open = () => (current ??= openPostgresSource(connect, categories));
	const close = async () => {
		const opened = current;
		current = undefined;
		await opened?.then((source) => source.close()).catch(() => {});
	};
	return {
		close,
		async read(use) {
			try {
				return await use(await open());
			} catch (error) {
				if (!(error instanceof ReleaseChanged)) throw error;
			}
			// Everything is read again from the release that is published now.
			await close();
			try {
				return await use(await open());
			} catch (error) {
				throw error instanceof ReleaseChanged ? new SourceUnavailable('failed', error) : error;
			}
		}
	};
}
