import type { Brings } from './quest-brings.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { SearchType } from '../../search-address.ts';
import type { ShownDialogueText, WebDialogue } from '../../contracts/dialogue.ts';
import type { QuestLink } from '../../contracts/quest-relations.ts';
import type { GuidanceType } from '../../contracts/guidance.ts';
import type { ListedType } from '../../contracts/listed.ts';
import type { ClaimState, ItemSystems } from '../../contracts/systems.ts';
import type {
	Acquisition,
	EntityRef,
	ItemKind,
	ItemUse,
	LabelRef,
	Objective,
	Target,
	WebCharacter,
	WebCollection,
	WebEntity,
	WebItem,
	WebProgression,
	WebQuest,
	WebRelease,
	WebShop,
	WithheldTexts
} from '../../contracts/web.ts';
import type { FilteredList } from '../../filters.ts';
import type { OpeningRecords } from './openings.ts';
import type { SongRecord } from './songs.ts';
import type { TileRows } from './tiles.ts';
import type { Held, Holder, OutlineRow, Relation } from './outline.ts';
import type { ReferenceCondition, ReferenceKind } from '../../contracts/references.ts';
import type { ErrandList, PageTexts } from './read.ts';
import type { Category, NameSearch } from './search.ts';

/** `list` names the relation list that `page` counts in; all others show their first page. */
export type Window = { list: string | null; page: number; size: number };
/** One page of a list, empty if there is no such page, and the length of the whole list. */
export type Cut<Row> = { total: number; rows: Row[] };
/** A record that names the entity of a page. `at`: place in the list of a type without own pages. */
export type Backlink = { ref: EntityRef; state: ClaimState | null; condition: ReferenceCondition | null; at: number | null };
export type Backlinks = {
	/** Kinds that cannot be are left out. */
	backlinks?: Partial<Record<ReferenceKind, Cut<Backlink>>>;
	/** Of a merchant: all shops in order, because a page of the list ends by their offers. Else empty. */
	shops?: { position: number; offers: number; own: boolean; named: boolean }[];
};
export type CharacterDetail = Backlinks & { type: 'character'; rest: WebCharacter };
export type ItemDetail = Backlinks & {
	type: 'item';
	rest: Omit<WebItem, 'acquisition' | 'uses'>;
	/** Only kinds that the item has. */
	acquisition: Partial<Record<Acquisition['method'], Cut<Acquisition>>>;
	uses: Partial<Record<ItemUse['use'], Cut<ItemUse>>>;
	/** Every recipe and building that takes it. */
	makes?: Made[];
};
/** What takes an item as a material. `output`: what it makes; a building is that itself. `listed`: the uses of the item have it. */
export type Made = {
	ref: EntityRef;
	kind: 'recipe' | 'building';
	output: EntityFacts['output'];
	state: ClaimState | null;
	condition: ReferenceCondition | null;
	listed: boolean;
};
export type QuestDetail = Backlinks & {
	type: 'quest';
	rest: Omit<WebQuest, 'objectives'> & WithheldTexts;
	objectives: { goal: Omit<Objective, 'targetMatches'>; matches: Cut<Target> | null }[];
};
/** What a page has to know about an entity it only mentions. */
export type EntityFacts = {
	ref: EntityRef;
	/** A quest that is in an errand list. */
	errand: boolean;
	/** What a recipe makes. `not_shown`: something that is withdrawn. */
	output: EntityRef | 'not_shown' | null;
};
/** What a line of a search result says besides the name. Whole records can be very long. */
export type ResultFacts = {
	ref: EntityRef;
	kind: ItemKind | null;
	/** Of an item: the ones with a label. */
	categories: LabelRef[];
	/** Of an item: each once, in any order. */
	methods: Acquisition['method'][];
	quest: Pick<WebQuest, 'questKind' | 'giver'> | null;
};
/** What the lists and the map of the quests need of all of them. */
export type QuestOutline = {
	kinds: Partial<Record<WebQuest['questKind'], number>>;
	/** The quests of each kind, for the order of their list. */
	byKind: Partial<Record<WebQuest['questKind'], string[]>>;
	/** Of the people that have an ID, in the order of these. */
	givers: { id: string; quests: number }[];
	/** Which quest names which other one, from the stored references. */
	links: QuestLink[];
	/** Quests that a level lists, and those about which a text speaks of days. */
	levels: string[];
	days: string[];
	/** Those with an objective of a kind. Kinds that none has are left out. */
	goals: Partial<Record<Objective['kind'], string[]>>;
	/** Quests with a reward that stands for a recipe, as a candidate. */
	recipes: string[];
	/** By the ID of the quest: see `allBrings`. */
	brings: Record<string, Brings>;
};
export type ProgressionOutline = Pick<WebProgression, 'id' | 'progressionKind' | 'character'>;
/** Types whose records a list shows in full. */
/** `state`: of the claim of the quest. `giver`: tells quests with one name apart. */
export type FestivalQuest = { ref: EntityRef; state: ClaimState | null; giver: Target };
export type RecordType = 'recipe' | 'collection' | 'guild_role' | GuidanceType | ListedType;
/** `named`: its merchant has a name in some language. */
export type ShopOutline = { position: number; named: boolean; currencies: Target[]; stock: { length: number } };
export type CollectionOutline = Pick<WebCollection, 'id' | 'kind' | 'categories' | 'groups'>;
/** `own`: all their texts. `named`: only their names. */
export type WordsWanted = { own: EntityRef[]; named: EntityRef[]; labels: number[]; kinds: string[] };
/** Each text in the first language that has it: see `languagesFor`. In any order. */
export type Words = Pick<PageTexts, 'texts' | 'templates' | 'labels' | 'kinds' | 'withheld'> & {
	/** Things with a text that is withdrawn. `name`: their name is, or what they are called by. */
	notShown: { id: string; name: boolean }[];
};

/**
 * What the pages are made from. Everything one source returns is from one release, in the order of
 * the export, with `unavailable` already concealed. Unknown IDs are left out.
 */
type Payment = Pick<ItemUse, 'target' | 'merchant' | 'quantity' | 'purchaseQuantity'>;
export type Goods = {
	id: string;
	/** Of the merchants, with what they ask for. */
	buy: Cut<Pick<Acquisition, 'via' | 'quantity' | 'costs' | 'gives'>>;
	sell: WebItem['sell'];
	/** What an offer gives that asks for the item itself, or for something of which the item is one. */
	exchange: Cut<Payment>;
	exchange_condition: Cut<Payment>;
};
export interface PageSource {
	/** null: invented sample data. */
	readonly release: WebRelease | null;
	/** Finds by name, in the release of this source. */
	readonly search: NameSearch;
	resultFacts(refs: EntityRef[]): Promise<ResultFacts[]>;
	/** Of items, quests and characters, whose lists can be long. */
	detail(ref: EntityRef, window: Window): Promise<ItemDetail | QuestDetail | CharacterDetail | undefined>;
	/** Of several items at once, in this order, without those that are not there. */
	items(ids: string[], window: Window): Promise<ItemDetail[]>;
	entities(refs: EntityRef[]): Promise<WebEntity[]>;
	facts(refs: EntityRef[]): Promise<EntityFacts[]>;
	words(wanted: WordsWanted, locale: Locale): Promise<Words>;
	/** `total` counts all that fit, `named` those with a name in any language: they come first in `ids`, which are one page. `withheld`: those whose name is withheld, which are not among them. `notShown`: all without a name because theirs is withdrawn; they are in `ids`, at the end. */
	names(
		/** `ids`: only these. */
		filter: { type: EntityRef['type']; questKind?: WebQuest['questKind']; giver?: string; ids?: string[] },
		locale: Locale,
		offset: number,
		limit: number
	): Promise<{ total: number; named: number; withheld: number; ids: string[]; notShown: string[] }>;
	/** The release has this record, and an operator has withdrawn it. It is left out of every other answer. */
	notShown(ref: EntityRef): Promise<boolean>;
	/** All of a type, with or without a name. */
	count(type: EntityRef['type']): Promise<number>;
	/** All of a type in the order of the export, with or without a name, also if that is withheld. Only items have classes, each with the number of its label. */
	things(type: EntityRef['type']): Promise<{ id: string; classes: Pick<Category, 'kind' | 'label'>[]; emote: boolean }[]>;
	/** How each item can be had, one method for each way that is known: also of those without a name. */
	itemMethods(): Promise<{ id: string; methods: ResultFacts['methods'] }[]>;
	/** The names of a type as a reader of the language sees them, all at once: far less work than asking for thousands of single ones. What is not among them can still have a name that nobody could type. */
	allNames(type: Exclude<SearchType, 'recipe'>, locale: Locale): Promise<{ id: string; text: string; fallback: Locale | null }[]>;
	/** The same object for all requests of a release: never change it. */
	questOutline(): Promise<QuestOutline>;
	records<T extends RecordType>(type: T, offset: number, limit: number): Promise<Cut<Extract<WebEntity, { type: T }>>>;
	progressions(): Promise<ProgressionOutline[]>;
	/** `aims`: the quests with an objective that names the progression. `festivalQuests`: those that are likely for it. */
	progressionRecords(ids: string[]): Promise<{ record: WebProgression; aims: EntityRef[]; festivalQuests: FestivalQuest[] }[]>;
	errandOutline(): Promise<{ id: string; list: LabelRef }[]>;
	errands(ids: string[]): Promise<ErrandList['errands']>;
	/** Items that have this system, each with this one only. */
	systemItems(system: keyof ItemSystems, offset: number, limit: number): Promise<Cut<{ id: string; systems: ItemSystems }>>;
	/** Of these items, in this order. */
	systemsOf(system: keyof ItemSystems, ids: string[]): Promise<{ id: string; systems: ItemSystems }[]>;
	/** What these items are in trade, in this order: of the offers and the payments the first `rows` of each kind. */
	goods(ids: string[], rows: number): Promise<Goods[]>;
	/** What selling these items gives, in this order. */
	sales(ids: string[]): Promise<{ id: string; sell: WebItem['sell'] }[]>;
	/** Every record of a list with its marks. The marks are the same objects for all requests: never change them. */
	outline(list: FilteredList): Promise<OutlineRow[]>;
	/** The records that name one of these things, or whose condition one of them meets. In any order. */
	holders(relation: Relation, ids: string[]): Promise<Holder[]>;
	/** The same for each of the things. `named`: by this record this thing. */
	held(relation: Relation, ids: string[]): Promise<Held[]>;
	/** In the order of the export, as everything that has a `position`. */
	shopOutline(): Promise<ShopOutline[]>;
	/** Which collections stand in which. In the order of the export. */
	collectionOutline(): Promise<CollectionOutline[]>;
	/** What is unlocked by what, of all records. The same object for all requests of a release: never change it. */
	openings(): Promise<OpeningRecords>;
	/** All songs. The same object for all requests of a release: never change it. */
	songs(): Promise<SongRecord[]>;
	/** What the tiles of all items are made from: see `tilesFrom`. The same object for all requests of a release. */
	tiles(): Promise<TileRows>;
	shops(positions: number[]): Promise<WebShop[]>;
	/** Those of these quests with a dialogue that can be read. */
	withDialogue(quests: string[]): Promise<string[]>;
	/** Of one quest, with every text in the first language that has it. `not_shown`: an operator has withdrawn it. null: there is none. */
	dialogue(quest: string, locale: Locale): Promise<{ dialogue: WebDialogue; texts: (ShownDialogueText | null)[] } | 'not_shown' | null>;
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
