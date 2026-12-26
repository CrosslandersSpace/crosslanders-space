import type { Locale } from '../../contracts/locales.ts';
import type { GuidanceType } from '../../contracts/guidance.ts';
import type { ItemSystems } from '../../contracts/systems.ts';
import type {
	Acquisition,
	EntityRef,
	ItemUse,
	LabelRef,
	Objective,
	Target,
	WebEntity,
	WebItem,
	WebProgression,
	WebQuest,
	WebRelease,
	WebShop
} from '../../contracts/web.ts';
import type { ErrandList, PageTexts } from './read.ts';
import type { NameSearch } from './search.ts';

/** `list` names the relation list that `page` counts in; all others show their first page. */
export type Window = { list: string | null; page: number; size: number };
/** One page of a list, empty if there is no such page, and the length of the whole list. */
export type Cut<Row> = { total: number; rows: Row[] };
export type ItemDetail = {
	type: 'item';
	rest: Omit<WebItem, 'acquisition' | 'uses'>;
	/** Only kinds that the item has. */
	acquisition: Partial<Record<Acquisition['method'], Cut<Acquisition>>>;
	uses: Partial<Record<ItemUse['use'], Cut<ItemUse>>>;
};
export type QuestDetail = {
	type: 'quest';
	rest: Omit<WebQuest, 'objectives'>;
	objectives: { goal: Omit<Objective, 'targetMatches'>; matches: Cut<Target> | null }[];
};
/** What a page has to know about an entity it only mentions. */
export type EntityFacts = {
	ref: EntityRef;
	/** A quest that is in an errand list. */
	errand: boolean;
	/** What a recipe makes. */
	output: EntityRef | null;
};
/** What a line of a search result says besides the name. Whole records can be very long. */
export type ResultFacts = {
	ref: EntityRef;
	/** Of an item: the ones with a label. */
	categories: LabelRef[];
	/** Of an item: each once, in any order. */
	methods: Acquisition['method'][];
	quest: Pick<WebQuest, 'questKind' | 'giver'> | null;
};
export type ProgressionOutline = Pick<WebProgression, 'id' | 'progressionKind' | 'character'>;
/** Types whose records a list shows in full. */
export type RecordType = 'recipe' | 'collection' | 'guild_role' | GuidanceType;
export type ShopOutline = { position: number; currencies: Target[]; stock: { length: number } };
/** `own`: all their texts. `named`: only their names. */
export type WordsWanted = { own: EntityRef[]; named: EntityRef[]; labels: number[]; kinds: string[] };
/** Each text in the language asked for, else in English, else in Japanese. In any order. */
export type Words = Pick<PageTexts, 'texts' | 'templates' | 'labels' | 'kinds'>;

/**
 * What the pages are made from. Everything one source returns is from one release, in the order of
 * the export, with `unavailable` already concealed. Unknown IDs are left out.
 */
export interface PageSource {
	/** null: invented sample data. */
	readonly release: WebRelease | null;
	/** Finds by name, in the release of this source. */
	readonly search: NameSearch;
	resultFacts(refs: EntityRef[]): Promise<ResultFacts[]>;
	/** Of items and quests, whose lists can be long. */
	detail(ref: EntityRef, window: Window): Promise<ItemDetail | QuestDetail | undefined>;
	entities(refs: EntityRef[]): Promise<WebEntity[]>;
	facts(refs: EntityRef[]): Promise<EntityFacts[]>;
	words(wanted: WordsWanted, locale: Locale): Promise<Words>;
	/** `total` counts all that fit, `named` those with a name; `ids` are the named ones of one page. */
	names(
		filter: { type: EntityRef['type']; questKind?: WebQuest['questKind']; giver?: string },
		locale: Locale,
		offset: number,
		limit: number
	): Promise<{ total: number; named: number; ids: string[] }>;
	/** All of a type, with or without a name. */
	count(type: EntityRef['type']): Promise<number>;
	questKinds(): Promise<Partial<Record<WebQuest['questKind'], number>>>;
	records<T extends RecordType>(type: T, offset: number, limit: number): Promise<Cut<Extract<WebEntity, { type: T }>>>;
	progressions(): Promise<ProgressionOutline[]>;
	errandOutline(): Promise<{ id: string; list: LabelRef }[]>;
	errands(ids: string[]): Promise<ErrandList['errands']>;
	/** Items that have this system, each with this one only. */
	systemItems(system: keyof ItemSystems, offset: number, limit: number): Promise<Cut<{ id: string; systems: ItemSystems }>>;
	shopOutline(): Promise<ShopOutline[]>;
	shops(positions: number[]): Promise<WebShop[]>;
}

/** Why there is nothing to show. Never shown as an empty list, and never replaced by the sample. */
export const OUTAGES = ['none', 'withdrawn', 'failed'] as const;
export type Outage = (typeof OUTAGES)[number];
export class SourceUnavailable extends Error {
	readonly outage: Outage;
	constructor(outage: Outage, cause?: unknown) {
		super(`no data: ${outage}`, { cause });
		this.outage = outage;
	}
}
