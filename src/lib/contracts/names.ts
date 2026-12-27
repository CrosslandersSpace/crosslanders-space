import type { Locale } from './locales.ts';
import type { RecordType } from '../records/model.ts';

/**
 * Everything of the present release that a record can be about, with its name. The answer is the same for all
 * readers, so that asking for it says nothing about anybody. A row is the ID, then the name if there is one,
 * then its language if that is not `language`.
 */
export type NameIndex = {
	language: Locale;
	names: Record<RecordType, [id: string, name?: string, language?: Locale][]>;
};
