import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { GameTexts } from '../../src/lib/server/editorial/facts.ts';
import { digestOf } from '../../src/lib/server/editorial/stored.ts';
import { withheldKeys } from './project.ts';
import type { SourceText } from './source.ts';

/** The texts of a package by their key, as digests. Also of the words that have no public ID, which no release has. */
export function gameTextsOf(texts: Map<Locale, SourceText[]>): GameTexts {
	const { internalKeys, unfinishedKeys } = withheldKeys(texts);
	const byKey = new Map<Locale, Map<string | null, SourceText[]>>();
	return async ({ key, locale }) => {
		if (internalKeys.has(key) || unfinishedKeys.has(key)) return null;
		let list = byKey.get(locale);
		if (!list) byKey.set(locale, (list = Map.groupBy(texts.get(locale) ?? [], (t) => t.key)));
		const found = (list.get(key) ?? []).filter((t) => t.text.trim() !== '' && !t.text_state);
		// Several records can have the same text. If they ever differ, any change among them counts.
		return found.length > 0 ? digestOf([...new Set(found.map((t) => t.text))].sort()) : null;
	};
}
