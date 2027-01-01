import type { Locale } from '../contracts/locales.ts';
import type { EntityRef } from '../contracts/web.ts';

/** In which file a thing is. The page that starts the site needs this too, and nothing of what the files are made with. */

/** So many that one is small. */
export const ITEM_GROUPS = 64;
export const itemFile = (id: string) => `items-${Number(id) % ITEM_GROUPS}` as const;
export const QUEST_GROUPS = 16;
export const questFile = (id: string) => `quests-${Number(id) % QUEST_GROUPS}` as const;

/** Those of which a page shows one at a time, and most of what is written is about them. */
const WRITTEN_APART: readonly string[] = ['item', 'quest'] satisfies EntityRef['type'][];
export const TEXT_GROUPS = 8;
/** What is written of a thing beside its name. null: it is with all that is written of the others. */
export const textGroup = ({ type, id }: EntityRef): number | null => (WRITTEN_APART.includes(type) ? Number(id) % TEXT_GROUPS : null);
export const ownFile = (locale: Locale, group: number) => `own-${locale}-${group}` as const;

/** The words of the site in a language that its code does not have. */
export const wordsFile = (locale: Locale) => (locale === 'ja' || locale === 'en' ? null : (`words-${locale}` as const));

/** No address asks for these before its page does, so the page that starts the site need not know them. */
export const isLater = (name: string) => /^(texts|dialogue|names|held)-|^(records|articles|goods|assets-dyes|assets-motions)$/.test(name);
