import { openPostgresSource, ReleaseChanged, type Connect, type OpenSource, type Published } from './postgres.ts';
import { sampleSource } from './read.ts';
import { SourceUnavailable, type PageSource } from './source.ts';
import type { CategoryCache } from './store-search.ts';

/** The data of one request. */
export interface Reader {
	/** Runs `use` with one release from beginning to end. Throws SourceUnavailable. */
	read<T>(use: (source: PageSource) => Promise<T>): Promise<T>;
	close(): Promise<void>;
}

/** Of a store, whose release can change at any moment. */
export interface StoreReader extends Reader {
	/** Asks which release is public. All that is read afterwards is of the same one, unless it changes. */
	published(): Promise<Published>;
	/** Whether that release is still public. If not, the next `read` begins with the present one. */
	unchanged(): Promise<boolean>;
	/** The release, if everything so far was read from it alone and without any failure. */
	whole(): Published | null;
	/** Number of the last release that was seen, and why there was no data. For the records of failures. */
	readonly release: string | null;
	readonly failure: SourceUnavailable | null;
}

export const sampleReader: Reader = {
	read: (use) => use(sampleSource),
	close: async () => {}
};

/**
 * Connects when something is read, and once for the whole request. `categories` may be shared by all
 * requests to the same store.
 */
export function createStoreReader(connect: Connect, categories: CategoryCache = {}): StoreReader {
	let current: Promise<OpenSource> | undefined;
	let last: Published | null = null;
	let whole = true;
	let failure: SourceUnavailable | null = null;
	const open = () =>
		(current ??= openPostgresSource(connect, categories).then((source) => {
			last = source.published;
			return source;
		}));
	const close = async () => {
		const opened = current;
		current = undefined;
		await opened?.then((source) => source.close()).catch(() => {});
	};
	const unavailable = (error: unknown): unknown => {
		whole = false;
		if (error instanceof SourceUnavailable) failure = error;
		return error;
	};
	async function read<T>(use: (source: OpenSource) => Promise<T>): Promise<T> {
		try {
			return await use(await open());
		} catch (error) {
			if (!(error instanceof ReleaseChanged)) throw unavailable(error);
			whole = false;
		}
		// Everything is read again from the release that is published now.
		await close();
		try {
			return await use(await open());
		} catch (error) {
			throw unavailable(error instanceof ReleaseChanged ? new SourceUnavailable('failed', error) : error);
		}
	}
	return {
		close,
		read,
		published: () => read(async (source) => source.published),
		async unchanged() {
			try {
				await (await open()).confirm();
				return true;
			} catch (error) {
				whole = false;
				if (error instanceof ReleaseChanged) await close();
				return false;
			}
		},
		whole: () => (whole ? last : null),
		get release() {
			return last?.id ?? null;
		},
		get failure() {
			return failure;
		}
	};
}
