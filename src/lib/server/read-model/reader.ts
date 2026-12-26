import { openPostgresSource, ReleaseChanged, type Connect, type OpenSource } from './postgres.ts';
import { sampleData } from './read.ts';
import { SourceUnavailable, type PageSource } from './source.ts';

/** The data of one request. */
export interface Reader {
	/** Whether the pages show the sample. The item search exists only there so far. */
	readonly isSample: boolean;
	/** Runs `use` with one release from beginning to end. Throws SourceUnavailable. */
	read<T>(use: (source: PageSource) => Promise<T>): Promise<T>;
	close(): Promise<void>;
}

export const sampleReader: Reader = {
	isSample: true,
	read: (use) => use(sampleData.source),
	close: async () => {}
};

/** Connects when something is read, and once for the whole request. */
export function createStoreReader(connect: Connect): Reader {
	let current: Promise<OpenSource> | undefined;
	const open = () => (current ??= openPostgresSource(connect));
	const close = async () => {
		const opened = current;
		current = undefined;
		await opened?.then((source) => source.close()).catch(() => {});
	};
	return {
		isSample: false,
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
