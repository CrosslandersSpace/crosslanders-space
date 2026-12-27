import type { Locale } from '../../contracts/locales.ts';
import type { LabelRef } from '../../contracts/web.ts';
import type { Conditions, Place, ReadConditions } from '../../search-address.ts';
import { textsOf } from './read.ts';
import { readResults, type ResultPage } from './search-results.ts';
import type { Category } from './search.ts';
import type { PageSource } from './source.ts';

export type CategoryChoice = { key: string; kind: Category['kind']; name: LabelRef };
export type SearchContent = ResultPage & {
	kind: 'search';
	/** What was applied. Nothing is searched for if the text is too long. */
	conditions: Conditions;
	categories: CategoryChoice[];
	/** Items without a name, which come last; only counted while no condition is set. */
	unnamed: number;
	/** Items whose name is withdrawn; likewise. */
	notShown: number;
	/** Not listed, because their names are not for readers; counted likewise. */
	withheld: number;
};

/** null: there is no such page of results. */
export async function readItems(
	source: PageSource,
	{ tooLong, ignored, ...read }: ReadConditions,
	locale: Locale,
	place: Place
): Promise<SearchContent | null> {
	const known = await source.search.categories();
	const conditions = { ...read, categories: read.categories.filter((c) => known.some(({ key }) => key === c)) };
	const found = await readResults(source, tooLong ? null : { ...conditions, types: ['item'] }, locale, place);
	if (!found) return null;
	const categories = known.map(({ key, kind, label, nameless }): CategoryChoice => ({
		key,
		kind,
		name: { state: nameless ? 'no_text' : 'resolved', label }
	}));
	const free = !tooLong && !conditions.text && conditions.categories.length === 0 && !conditions.method;
	const all = free ? await source.names({ type: 'item' }, locale, 0, 0) : null;
	return {
		kind: 'search',
		conditions,
		tooLong,
		ignored: ignored || conditions.categories.length < read.categories.length,
		categories,
		...found,
		unnamed: all ? all.total - all.named - all.notShown.length : 0,
		notShown: all?.notShown.length ?? 0,
		withheld: all?.withheld ?? 0,
		texts: await textsOf(source, [found.results, categories], [], locale)
	};
}
