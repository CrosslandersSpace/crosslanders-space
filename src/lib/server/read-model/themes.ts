import { alike } from '../../alike.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { ViewId } from '../../contracts/views.ts';
import type { Word } from '../../hints.ts';
import type { Category } from './search.ts';
import { textsOf } from './read.ts';
import type { PageSource } from './source.ts';

/** The kinds of categories that a view leads to by theme, in the order of the page. */
const KINDS: Partial<Record<ViewId, readonly Category['kind'][]>> = {
	G08: ['decor_category', 'decor_style', 'decor_utility', 'decor_size'],
	I04V: ['decor_category', 'decor_style', 'clothing_part', 'clothing_style']
};
/** `word` null: it has no name in any language. `key`: as the search of the items has it in its address. */
export type Theme = { key: string; word: Pick<Word, 'text' | 'fallback'> | null };
export type ThemeGroup = {
	kind: Category['kind'];
	themes: Theme[];
	/** Without a name and therefore not to be told apart. */
	alike: number;
};

/** The categories of the present release: what they are is never written down here, because it changes with a release. */
export async function readThemes(source: PageSource, view: ViewId, locale: Locale): Promise<ThemeGroup[]> {
	const kinds = KINDS[view] ?? [];
	if (kinds.length === 0) return [];
	const known = (await source.search.categories()).filter((c) => kinds.includes(c.kind));
	const same = alike(known, (c) => c.kind, (c) => c.nameless);
	const names = known.map(({ label, nameless }) => ({ state: nameless ? ('no_text' as const) : ('resolved' as const), label }));
	const { labels } = await textsOf(source, [names], [], locale);
	const order = new Intl.Collator(locale, { numeric: true });
	return kinds.flatMap((kind) => {
		const own = known.filter((c) => c.kind === kind);
		if (own.length === 0) return [];
		const themes = own
			.filter((c) => !same.has(c))
			.map(({ key, label, nameless }): Theme => {
				const word = nameless ? undefined : labels.find((l) => l.label === label);
				return { key, word: word ? { text: word.text, fallback: word.fallback } : null };
			})
			.sort((a, b) => Number(!a.word) - Number(!b.word) || order.compare(a.word?.text ?? '', b.word?.text ?? ''));
		return [{ kind, themes, alike: own.length - themes.length }];
	});
}
