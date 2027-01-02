import { bookOf, namesOf, type BookFile, type BookNames } from '../book/make.ts';
import type { BookSource } from '../contracts/book.ts';
import { NO_ASSETS, type AssetIndex } from '../contracts/assets.ts';
import { conceal } from '../contracts/conceal.ts';
import type { Published, Article } from '../contracts/articles.ts';
import { chooseTexts, type ShownDialogueText, type WebDialogue } from '../contracts/dialogue.ts';
import { LOCALES, type Locale } from '../contracts/locales.ts';
import type { EntityRef, LabelRow, TemplateRow, TextRow, KindRow, WebEntity, WebProjection, WebRelease, WebShop } from '../contracts/web.ts';
import { SEARCH_TYPES } from '../search-address.ts';
import { WAYS, type FilteredList } from '../filters.ts';
import type { AssetSource } from '../server/assets/source.ts';
import type { ArticleSource } from '../server/editorial/source.ts';
import { entityKey, textKey } from '../server/read-model/lists.ts';
import { createMemorySource } from '../server/read-model/memory.ts';
import { labelsIn, rawRows } from '../server/read-model/outline.ts';
import type { Reader } from '../server/read-model/reader.ts';
import { SourceUnavailable, type PageSource } from '../server/read-model/source.ts';
import { songsIn } from '../server/read-model/songs.ts';
import { tileRowsIn, type TileRows } from '../server/read-model/tiles.ts';
import { compact, whole, type Compact } from './compact.ts';
import { GUIDE_ANSWERS, guideFilesOf, guideSource, type GuideFile, type GuideSource } from './guide.ts';
import { aroundOf, itemFilesOf, itemSource, type AroundFile, type ItemsFile, type ItemSource } from './items.ts';
import type { PlainWords } from '../languages/apart.ts';
import { ownFile, TEXT_GROUPS, textGroup, wordsFile, type itemFile } from './names.ts';
import { packed, unpacked, type PicturesFile } from './pictures.ts';
import { firstOf, namedIn, partsOf, seenNames, searchSource, type PartRow, type SearchFile, type SearchSource, type SeenFile } from './parts.ts';

/** A release in files. Everybody can read them in full, so nothing is in them that no page may show. */
type Records = { release: WebRelease | null; entities: WebEntity[]; shops: WebShop[]; /** The quests that have a dialogue. */ told: string[] };
/**
 * The names in all languages, for each thing one place for each of LOCALES: only for a search that the parts cannot
 * answer. It is the largest file, and no page waits for it.
 */
type Names = { names: [EntityRef['type'], string, (string | null)[]][] };
/** Most are of items and quests, and a list of one kind needs only those of it. */
export const NAME_FILES = ['names-item', 'names-quest', 'names-other'] as const;
export type NameFile = (typeof NAME_FILES)[number];
const nameFile = (type: EntityRef['type']): NameFile => (type === 'item' || type === 'quest' ? `names-${type}` : 'names-other');
/**
 * What a page in this language shows, each text in the first language that has it. Not the names that `seen` has. The
 * labels that a list can be narrowed by are also here in English, which orders them.
 */
type Texts = { texts: TextRow[]; templates: TemplateRow[]; kinds: KindRow[]; labels: LabelRow[] };
/** The dialogues of some of the quests, each line in the first language that has it. Asked for only by the page of one of them. */
type Told = { dialogue: WebDialogue; texts: (ShownDialogueText | null)[] }[];
/** So many that one is small. */
const GROUPS = 16;
const dialogueFile = (locale: Locale, group: number) => `dialogue-${locale}-${group}` as const;
const groupOf = (quest: string) => Number(quest) % GROUPS;
export type FileName = 'book' | `book-${Locale}` | NonNullable<ReturnType<typeof wordsFile>> | `said-${Locale}` | ReturnType<typeof ownFile> | 'around' | GuideFile | ReturnType<typeof itemFile> | 'release' | 'search' | `seen-${Locale}` | 'records' | NameFile | 'tiles' | 'articles' | AssetFile | `texts-${Locale}` | ReturnType<typeof dialogueFile>;

/**
 * The index of the pictures, models and sounds, cut by who asks: every page shows the Waystation, few have a model. A part
 * that is in none of these is asked for with the first.
 */
const ASSETS = {
	'assets-place': ['waystation', 'only'],
	'assets-pictures': ['pictures'],
	'assets-signs': ['signs'],
	'assets-models': ['models', 'lamps', 'poses', 'skins', 'fills'],
	'assets-motions': ['motions', 'faces'],
	'assets-dyes': ['dyes', 'markings', 'flames', 'effects', 'turns', 'views', 'season'],
	'assets-songs': ['scores', 'instruments', 'sounds']
} as const satisfies Record<string, (keyof AssetIndex)[]>;
export type AssetFile = keyof typeof ASSETS;
const ASSET_FILES = Object.keys(ASSETS) as AssetFile[];
type Placed = (typeof ASSETS)[AssetFile][number];
/** Does not compile if a part of the index is in no file. */
const fileOf = (part: keyof AssetIndex): AssetFile => ASSET_FILES.find((file) => (ASSETS[file] as readonly string[]).includes(part satisfies Placed))!;

const isName = (t: TextRow) => t.field === 'name' && t.part === null;
/**
 * Without what no reader sees and only the editors need: on what of the game the words rest. The site is of one release,
 * and is not built when anything they rest on is another thing in it. To ask that again in the browser took the English
 * words of labels, which are only in the files of the English pages: in the other languages good parts were withheld.
 */
const forReaders = (articles: Published<Article>[]) =>
	articles.map((article) => ({
		...article,
		summary: withoutSources(article.summary),
		sections: article.sections.map((s) => ({ ...s, blocks: s.blocks.map(withoutSources) }))
	}));
const withoutSources = <B extends Article['sections'][number]['blocks'][number]>(block: B): B =>
	block.kind === 'text' ? { ...block, rests: [] } : block;

/** These are short enough as they are, and read without another step. */
const isPlain = (name: FileName) => name === 'search' || name.startsWith('seen-') || name.startsWith('words-');
const isPictures = (name: FileName) => name === 'assets-pictures';
export type Files = { files: Map<FileName, unknown>; parts: PartRow[][] };
export async function filesOf(projection: WebProjection, articles: Published<Article>[], assets: AssetIndex = NO_ASSETS, /** In more names than this a pair of characters is common: see `parts.ts`. */ most?: number, book?: BookSource): Promise<Files> {
	const { release } = projection;
	const { entities, shops, dialogues } = conceal({ entities: projection.entities, shops: projection.shops, dialogues: projection.dialogues });
	// A text is only of something that is there.
	const there = new Set(entities.map((e) => `${e.type}|${e.id}`));
	const of = <Row extends { ref: EntityRef }>(rows: Row[]) => rows.filter(({ ref }) => there.has(`${ref.type}|${ref.id}`));
	const texts = of(projection.texts);
	const templates = of(projection.templates);
	const names = new Map<string, Names['names'][number]>();
	for (const { ref, locale, text } of texts.filter(isName)) {
		const key = `${ref.type}|${ref.id}`;
		if (!names.has(key)) names.set(key, [ref.type, ref.id, LOCALES.map(() => null)]);
		names.get(key)![2][LOCALES.indexOf(locale)] = text;
	}
	const inLists = new Set((Object.keys(WAYS) as FilteredList[]).flatMap((list) => labelsIn(rawRows(list, { entities, shops }))));
	const onPages = projection.labels.filter((l) => !inLists.has(l.label));
	const { search, seen, parts } = partsOf({ ...projection, texts }, entities, most);
	const files = new Map<FileName, unknown>([
		['release', compact(release)],
		['search', search],
		['records', compact({ release, entities, shops, told: dialogues.map((d) => d.quest) } satisfies Records)],
		['tiles', compact(tileRowsIn(entities, { labels: projection.labels, texts }))],
		['articles', compact(forReaders(articles))]
	]);
	for (const file of NAME_FILES) files.set(file, compact({ names: [...names.values()].filter(([type]) => nameFile(type) === file) } satisfies Names));
	for (const file of ASSET_FILES) if (file !== 'assets-pictures') files.set(file, compact(Object.fromEntries(ASSETS[file].map((part) => [part, assets[part]]))));
	files.set('assets-pictures', packed(assets.pictures));
	files.set('around', compact(aroundOf(entities, (key) => (SEARCH_TYPES as readonly string[]).includes(key.slice(0, key.indexOf('|'))))));
	for (const [name, items] of itemFilesOf({ entities, shops }, (key) => names.has(key))) files.set(name, compact(items));
	for (const [name, answer] of await guideFilesOf({ ...projection, entities, shops, dialogues })) files.set(name, compact(answer));
	const inSeen = new Set(namedIn(search).map(entityKey));
	const others = texts.filter((t) => isName(t) && !inSeen.has(entityKey(t.ref)));
	const ofLists = projection.labels.filter((l) => inLists.has(l.label));
	const rest = texts.filter((t) => !isName(t));
	const groups = Map.groupBy(dialogues, (d) => groupOf(d.quest));
	const lines = Map.groupBy(projection.dialogueTexts, (t) => t.quest);
	const made = book && bookOf(entities, book);
	if (made) files.set('book', compact(made));
	for (const locale of LOCALES) {
		files.set(`seen-${locale}`, seen(locale));
		const first = <Row extends { locale: Locale }>(rows: Row[], keyOf: (row: Row) => string) => firstOf(rows, locale, keyOf);
		const labels = (rows: LabelRow[], its: Locale) => firstOf(rows, its, (l) => String(l.label));
		if (made) files.set(`book-${locale}`, compact(namesOf(made, locale, { texts: first(texts.filter(isName), textKey), labels: labels(projection.labels, locale) })));
		const own: Texts = {
			texts: [...first(others, textKey), ...first(rest, textKey)],
			templates: first(templates, textKey),
			kinds: first(projection.kinds, (k) => k.questKind),
			labels: [...labels(onPages, locale), ...labels(ofLists, locale), ...(locale === 'en' ? [] : labels(ofLists, 'en'))]
		};
		files.set(`texts-${locale}`, compact(own));
		// The same again in parts, of which a page needs few: the whole is only for what asks for the whole release.
		const inGroup = <Row extends { ref: EntityRef }>(rows: Row[], group: number | null) => rows.filter((row) => textGroup(row.ref) === group);
		files.set(`said-${locale}`, compact({ ...own, texts: inGroup(own.texts, null), templates: inGroup(own.templates, null) } satisfies Texts));
		for (let group = 0; group < TEXT_GROUPS; group++)
			files.set(ownFile(locale, group), compact({ texts: inGroup(own.texts, group), templates: inGroup(own.templates, group), kinds: [], labels: [] } satisfies Texts));
		for (const [group, some] of groups) {
			const told: Told = some.map((dialogue) => ({ dialogue, texts: chooseTexts(lines.get(dialogue.quest) ?? [], dialogue.texts, locale) }));
			files.set(dialogueFile(locale, group), compact(told));
		}
	}
	return { files, parts };
}

/** What `searchSource`, `itemSource` and `guideSource` answer. */
const SMALL = new Set<string>([...GUIDE_ANSWERS, 'dialogue', 'resultFacts', 'facts', 'words', 'names', 'detail', 'items', 'progressions', 'collectionOutline', 'notShown'] satisfies (keyof SearchSource | keyof ItemSource | keyof GuideSource | 'dialogue')[]);

const unavailable = (cause: unknown): never => {
	throw new SourceUnavailable('failed', cause);
};

/** `prepare` makes a search ready before somebody searches. `words`: of a language that the code does not have, for `haveWords`. */
export type SiteFiles = { words(locale: Locale): Promise<PlainWords | null>; reader(locale: Locale): Reader; prepare(locale: Locale): Promise<void>; articles: ArticleSource; assets: AssetSource; /** null: this site has none. */ book: ((locale: Locale) => Promise<Book>) | null };
export type Book = BookFile & { names: BookNames };

/** `load` gets a file, and `loadPart` one of the parts of the names. One that did not come is asked for again with the next page. */
export function openFiles(load: (name: FileName) => Promise<unknown>, loadPart: (number: number) => Promise<PartRow[]>, hasBook = false): SiteFiles {
	const kept = new Map<string, Promise<unknown>>();
	const once = <T>(key: string, make: () => Promise<T>): Promise<T> => {
		if (!kept.has(key)) {
			const made = make();
			kept.set(key, made);
			made.catch(() => kept.delete(key));
		}
		return kept.get(key) as Promise<T>;
	};
	const file = <T>(name: FileName) => once(name, async () => (isPlain(name) ? ((await load(name)) as T) : isPictures(name) ? ({ pictures: unpacked((await load(name)) as PicturesFile) } as T) : whole<T>((await load(name)) as Compact)));
	const wholeSource = (locale: Locale) =>
		once(`source ${locale}`, async () => {
			const [{ told: has, ...records }, texts] = await Promise.all([file<Records>('records'), written(locale)]);
			const projection: WebProjection = { ...records, ...texts, textStates: [], dialogues: [], dialogueTexts: [] };
			const inAll = () =>
				once('all names', async () =>
					(await allNames(NAME_FILES)).flatMap(([type, id, words]) =>
						words.flatMap((text, i): TextRow[] => (text === null ? [] : [{ ref: { type, id }, part: null, field: 'name', locale: LOCALES[i]!, text }]))
					)
				);
			const all = () => once(`all names ${locale}`, async () => createMemorySource({ ...projection, texts: [...(await inAll()), ...texts.texts.filter((t) => !isName(t))] }, { concealed: true }));
			const search = Object.fromEntries((['find', 'near', 'categories', 'kinds', 'sides', 'dyes'] as const).map((name) => [name, async (asked: never) => (await all()).search[name](asked)]));
			// Not copied: that would make its search, which takes longer than all that a page needs, and hardly any page asks it.
			const own = Object.create(createMemorySource(projection, { concealed: true }), { search: { value: { release: 'sample', ...search } } }) as PageSource;
			return Object.assign(own, {
				// It looks at the names in every language, as the search does.
				songs: () => once('songs', async () => songsIn(records.entities, await inAll())),
				withDialogue: async (ids) => ids.filter((id) => has.includes(id)),
				dialogue: async (quest) => {
					return has.includes(quest) ? told(locale, quest) : null;
				}
			} satisfies Partial<PageSource>);
		});
	const allNames = async (files: readonly NameFile[]) => (await Promise.all(files.map((name) => file<Names>(name)))
		.catch(unavailable)).flatMap((f) => f.names);
	const told = async (locale: Locale, quest: string) => {
		const some = await file<Told>(dialogueFile(locale, groupOf(quest))).catch(unavailable);
		return some.find((t) => t.dialogue.quest === quest) ?? null;
	};
	/** The names in a language, with one of the files of what else is written in it. */
	const written = async (locale: Locale, rest: `texts-${Locale}` | `said-${Locale}` = `texts-${locale}`) => {
		const [texts, search, seen] = await Promise.all([file<Texts>(rest), file<SearchFile>('search'), file<SeenFile>(`seen-${locale}`)]);
		return { ...texts, texts: [...seenNames(search, seen, locale), ...texts.texts] };
	};
	const ofItem = (locale: Locale, lineOf: (key: string) => ReturnType<SearchSource['lineOf']>) =>
		itemSource({ lineOf, around: () => file<AroundFile>('around').catch(unavailable), said: () => written(locale, `said-${locale}`), own: (group) => file<Texts>(ownFile(locale, group)), items: (name) => file<ItemsFile>(name) }, locale, () => wholeSource(locale).catch(unavailable));
	/** All but what only the whole release can say. */
	const small = (locale: Locale) =>
		once(`search ${locale}`, async () => {
			const known: { from?: SearchSource } = {};
			const next = ofItem(locale, (key) => known.from!.lineOf(key));
			known.from = await searchSource(
				{
					search: () => file<SearchFile>('search'),
					seen: (l) => file<SeenFile>(`seen-${l}`),
					part: (number) => once(`part ${number}`, () => loadPart(number)).catch(unavailable),
					names: (types) => allNames([...new Set(types.map(nameFile))])
				},
				locale,
				() => wholeSource(locale).catch(unavailable),
				next
			);
			const guide = guideSource((name) => file(name), (quest) => known.from!.lineOf(entityKey({ type: 'quest', id: quest }))?.quest?.questKind === 'friendship_arc', () => wholeSource(locale).catch(unavailable));
			return {
				...guide,
				...next,
				...known.from,
				detail: async (ref, window) => (ref.type === 'quest' || ref.type === 'character' ? guide : next).detail(ref, window),
				dialogue: async (quest) => ((await guide.withDialogue([quest])).length > 0 ? told(locale, quest) : null)
			} satisfies Partial<PageSource>;
		});
	/** Opens only what is asked for: a page of results needs a small part of the release. */
	const source = async (locale: Locale): Promise<PageSource> => {
		const release = await file<WebRelease | null>('release');
		const late = <Name extends keyof PageSource>(name: Name, open: () => Promise<Pick<PageSource, Name>>) =>
			async (...asked: unknown[]) => {
				const from = await open().catch(unavailable);
				return (from[name] as (...asked: unknown[]) => Promise<unknown>)(...asked);
			};
		const search = Object.fromEntries((['find', 'near', 'categories', 'kinds', 'sides', 'dyes'] as const).map((name) => [name, async (asked: never) => (await small(locale).catch(unavailable)).search[name](asked)]));
		return new Proxy({ release, search: { release: 'sample', ...search }, tiles: () => file<TileRows>('tiles').catch(unavailable), then: undefined } as unknown as PageSource, {
			get: (known, name) =>
				name in known || typeof name === 'symbol'
					? Reflect.get(known, name)
					: SMALL.has(name)
						? late(name as 'facts', () => small(locale))
						: late(name as 'detail', () => wholeSource(locale))
		});
	};
	return {
		reader: (locale) => ({
			read: async <T>(use: (source: PageSource) => Promise<T>) => {
				const opened = await source(locale).catch(unavailable);
				return use(opened);
			},
			close: async () => {}
		}),
		words: async (locale) => {
			const name = wordsFile(locale);
			return name && file<PlainWords>(name);
		},
		prepare: async (locale) => void (await small(locale)),
		book: hasBook ? async (locale) => {
			const [book, names] = await Promise.all([file<BookFile>('book'), file<BookNames>(`book-${locale}`)]).catch(unavailable);
			return { ...book, names };
		} : null,
		// The files themselves are given out beside the site.
		assets: {
			sample: false,
			index: async (...parts) => {
				const asked = parts.length === 0 ? ASSET_FILES : [...new Set(parts.map(fileOf))];
				return Object.assign({}, ...(await Promise.all(asked.map((name) => file<Partial<AssetIndex>>(name))))) as AssetIndex;
			},
			file: async () => null
		},
		articles: {
			sample: false,
			inBuild: true,
			articles: async <V extends Article['view']>(view: V) =>
				(await file<Published<Article>[]>('articles')).filter((a): a is Published<Extract<Article, { view: V }>> => a.view === view),
			mark: async () => null,
			unchanged: async () => true
		}
	};
}
