import type { ClassKind } from './item-facts.ts';

/** What a thing is, as far as its categories say it. `other`: they do not. */
const KINDS = { clothing_part: 'clothes', clothing_style: 'clothes', decor_category: 'furniture', decor_style: 'furniture', decor_size: 'furniture', resource_family: 'material', food: 'food' } as const satisfies Partial<Record<ClassKind, string>>;
export type IconKind = (typeof KINDS)[keyof typeof KINDS] | 'other';
export const iconOf = (kinds: ClassKind[]): IconKind => {
	const kind = kinds.find((k): k is keyof typeof KINDS => k in KINDS);
	return kind ? KINDS[kind] : 'other';
};
