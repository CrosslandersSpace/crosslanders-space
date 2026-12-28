import type { ItemKind } from '../../src/lib/contracts/web.ts';

/** The categories of the export, which are never shown, by what they are here. What is in neither list is `other`. */
const CATALOGS: Record<string, ItemKind> = {
	Decoration: 'furniture',
	Clothing: 'clothes',
	SCRE_ResourceDomain: 'material',
	SCRE_GiftDomain: 'gift',
	SCRE_BuildingKitDomain: 'building',
	SCRE_QuestItemDomain: 'quest'
};
const CATEGORIES: Record<string, ItemKind> = {
	// Colours and patterns for parts of a building.
	'Decoration|Wall': 'dye',
	'Decoration|Floor': 'dye',
	'Decoration|Roof': 'dye',
	'Decoration|Ceiling': 'dye',
	'Clothing|Glider': 'travel',
	'SCRE_CollectionDomain|Mount': 'travel',
	'SCRE_CollectionDomain|Song': 'song',
	'SCRE_CollectionDomain|Emote': 'emote',
	'SCRE_CollectionDomain|Mood': 'emote',
	'SCRE_ResourceDomain|Dye': 'dye',
	'SCRE_ResourceDomain|SpiritSupply': 'food',
	'SCRE_ResourceDomain|Pattern': 'other',
	'SCRE_ResourceDomain|BookPage': 'other',
	'SCRE_ResourceDomain|Gift': 'gift',
	'SCRE_CraftDomain|Tool': 'tool',
	'SCRE_CraftDomain|ToolEnhancement': 'tool',
	'SCRE_CraftDomain|Offering': 'gift',
	'SCRE_CraftDomain|QuestItem': 'quest',
	'SCRE_ProgressionDomain|QuestItem': 'quest',
	'SCRE_CraftDomain|RoomKit': 'building',
	'SCRE_DecorKeyDomain|RoomKit': 'building',
	'SCRE_DecorKeyDomain|House': 'building',
	'SCRE_DecorKeyDomain|Traversable': 'building',
	'SCRE_DecorKeyDomain|Plants': 'furniture',
	'SCRE_GiftDomain|Currency': 'other',
	'SCRE_GiftDomain|Facility': 'other'
};
const find = (list: Record<string, ItemKind>, key: string) => (Object.hasOwn(list, key) ? list[key] : undefined);
export const kindOfItem = (catalog: string | null, category: string): ItemKind => find(CATEGORIES, `${catalog}|${category}`) ?? find(CATALOGS, catalog ?? '') ?? 'other';
