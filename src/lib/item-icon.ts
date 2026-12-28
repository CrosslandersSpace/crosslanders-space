import type { ClassKind } from './item-facts.ts';
import type { ItemKind } from './contracts/web.ts';

/** What a thing is, as far as its categories say it: for a release that does not say it itself. */
const KINDS = { clothing_part: 'clothes', clothing_style: 'clothes', decor_category: 'furniture', decor_style: 'furniture', decor_size: 'furniture', resource_family: 'material', food: 'food' } as const satisfies Partial<Record<ClassKind, ItemKind>>;
export const iconOf = (own: ItemKind | null | undefined, kinds: ClassKind[]): ItemKind => {
	const kind = kinds.find((k): k is keyof typeof KINDS => k in KINDS);
	return own ?? (kind ? KINDS[kind] : 'other');
};
/** What splits the items of a kind, the most helpful one first. */
export const FILTERS: Record<ItemKind, readonly ClassKind[]> = {
	furniture: ['decor_category', 'series', 'decor_style', 'decor_size', 'rarity'],
	clothes: ['clothing_part', 'series', 'clothing_style', 'rarity'],
	dye: ['decor_category', 'rarity'],
	building: ['decor_size'],
	material: ['resource_family', 'season', 'rarity'],
	food: [],
	tool: ['tier'],
	gift: ['rarity'],
	song: [],
	emote: [],
	travel: ['rarity'],
	quest: [],
	other: []
};
/** A choice that leaves more than this share of a kind only costs a click. */
export const TOO_MANY = 0.8;
