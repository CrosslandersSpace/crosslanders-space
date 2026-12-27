import type { Locale } from './locales.ts';
import type { WebItem } from './web.ts';
import type { RecordType } from '../records/model.ts';

/** `categories`: places in the list of all categories. The language is there only if it is not that of the index. */
export type NameRow = [id: string, categories: number[], name?: string, language?: Locale];
/**
 * Everything of the present release that a record can be about, with its name. The answer is the same for all
 * readers, so that asking for it says nothing about anybody.
 */
export type NameIndex = {
	language: Locale;
	categories: { kind: WebItem['classification'][number]['kind']; name: string; language?: Locale }[];
	names: Record<RecordType, NameRow[]>;
	/** The items that are emotes: only they can be unlocked. */
	emotes: string[];
};
