import type { Reader, StoreReader } from './read-model/reader.ts';
import { SourceUnavailable } from './read-model/source.ts';

/** `sample`: this site has no store and shows the invented sample. `release`: the number in the store. */
export type Health = {
	state: 'fine' | 'no_published_release' | 'store_not_reachable' | 'sample';
	release: string | null;
};

/** Says nothing about why: the records of failures do. */
export async function readHealth(reader: Reader | StoreReader): Promise<Health> {
	if (!('published' in reader)) return { state: 'sample', release: null };
	try {
		return { state: 'fine', release: (await reader.published()).id };
	} catch (error) {
		const none = error instanceof SourceUnavailable && error.outage !== 'failed';
		return { state: none ? 'no_published_release' : 'store_not_reachable', release: null };
	}
}
