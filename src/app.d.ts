import type { Book } from './lib/test-site/files.ts';
import type { AssetSource } from './lib/server/assets/source.ts';
import type { ArticleSource } from './lib/server/editorial/source.ts';
import type { Reader } from './lib/server/read-model/reader.ts';
import type { Outage } from './lib/server/read-model/source.ts';

declare global {
	namespace App {
		interface Error {
			/** Why there is no data at all. */
			outage?: Outage;
			/** The record is withdrawn. */
			notShown?: boolean;
			/** The place of the articles does not answer. */
			noArticles?: boolean;
			/** The caller asks too often: the seconds to wait. */
			wait?: number;
		}
		interface Locals {
			data: Reader;
			/** An error in the code of a page, with its place there. */
			broken?: { place: string | null };
			articles: ArticleSource;
			/** The page that comes is one window. */
			fills?: boolean;
			/** Pictures, models and sounds. */
			assets: AssetSource;
			/** The book of items, in words for a reader of the page. null: there is none, and the list of the items is the way in. */
			book?: (() => Promise<Book>) | null;
		}
	}
}

export {};
