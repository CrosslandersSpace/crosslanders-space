import type { ArticleSource } from './lib/server/editorial/source.ts';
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
			articles: ArticleSource;
		}
	}
}

export {};
