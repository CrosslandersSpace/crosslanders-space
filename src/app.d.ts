import type { Reader } from './lib/server/read-model/reader.ts';
import type { Outage } from './lib/server/read-model/source.ts';

declare global {
	namespace App {
		interface Error {
			/** Why there is no data at all. */
			outage?: Outage;
		}
		interface Locals {
			data: Reader;
			/** An error in the code of a page, with its place there. */
			broken?: { place: string | null };
		}
	}
}

export {};
