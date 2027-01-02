import type { Locale } from './locales.ts';
import type { WebItem } from './web.ts';
import type { RecordType } from '../records/model.ts';

/** `categories`: places in the list of all categories. The language is there only if it is not that of the index. */
export type NameRow = [id: string, categories: number[], name?: string, language?: Locale];
/** Without a name in any language it has the number of its label, which is good for this index only and never shown. */
export type NamedCategory = { kind: WebItem['classification'][number]['kind'] } & ({ name: string; language?: Locale } | { label: number });
/**
 * Everything of the present release that a record can be about, with its name. The answer is the same for all
 * readers, so that asking for it says nothing about anybody.
 */
export type NameIndex = {
	language: Locale;
	categories: NamedCategory[];
	/** A row without a name: there is none in any language. */
	names: Record<RecordType, NameRow[]>;
	/** There is a name that is not for readers, or it is withdrawn, or what a recipe makes is. Only the numbers: nothing else of them belongs in here. */
	withheld: Record<RecordType, string[]>;
	/** The items that are emotes: only they can be unlocked. */
	emotes: string[];
};
