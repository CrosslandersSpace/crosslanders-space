import { error } from '@sveltejs/kit';
import type { WebRelease } from '../contracts/web.ts';
import type { Reader } from './read-model/reader.ts';
import { SourceUnavailable, type Outage, type PageSource } from './read-model/source.ts';

/** For the frame of a page, which is there with or without data. */
export type ReleaseNote = { release: WebRelease | null; outage: Outage | null };

function outageOf(problem: unknown): Outage {
	if (!(problem instanceof SourceUnavailable)) throw problem;
	if (problem.outage === 'failed') {
		// Only the code: messages of a database can contain values and addresses.
		const { code } = (problem.cause ?? {}) as { code?: unknown };
		console.error(`store not available: ${typeof code === 'string' ? code : 'no code'}`);
	}
	return problem.outage;
}

export async function readRelease(data: Reader): Promise<ReleaseNote> {
	try {
		return { release: await data.read(async (source) => source.release), outage: null };
	} catch (problem) {
		return { release: null, outage: outageOf(problem) };
	}
}

/** Without data a page is an error page that says why. */
export async function readContent<T>(data: Reader, use: (source: PageSource) => Promise<T>): Promise<T> {
	try {
		return await data.read(use);
	} catch (problem) {
		error(503, { message: 'no data', outage: outageOf(problem) });
	}
}
