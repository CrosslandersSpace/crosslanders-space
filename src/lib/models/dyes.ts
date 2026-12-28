import type { AssetIndex, DyePlace } from '../contracts/assets.ts';
import type { Dye, DyeCondition } from '../contracts/details.ts';

const labelOf = (tag: DyeCondition['tags'][number]) => ('label' in tag ? tag.label : null);

/** Whether a dye meets a condition as the game files state it. A tag without a number can be met by nothing that is known. */
export function meets(dye: { id: string; labels: number[] }, { things, tags }: DyeCondition): boolean {
	if (things.some((t) => t.state === 'resolved' && t.ref.type === 'item' && t.ref.id === dye.id)) return true;
	if (tags.length === 0) return false;
	const has = (tag: (typeof tags)[number]) => dye.labels.includes(labelOf(tag) ?? NaN);
	const any = tags.filter((t) => t.role === 'any');
	return tags.every((t) => t.role !== 'all' || has(t)) && tags.every((t) => t.role !== 'no' || (labelOf(t) !== null && !has(t))) && (any.length === 0 || any.some(has));
}

/** The dyes for one place of a model, from all settings of the item. Of several conditions any one is enough here: how they combine is not known. */
export function dyesFor(place: DyePlace, settings: Dye[], dyes: Pick<AssetIndex['dyes'][number], 'id' | 'labels'>[]): string[] {
	const conditions = settings.flatMap(({ dyeing: { value } }) =>
		!value ? [] : place === 'item' ? value.accepts : place === 'accent' ? value.accent : value.parts.filter((p) => `part-${p.part}` === place).flatMap((p) => p.accepts)
	);
	return dyes.filter((d) => conditions.some((c) => meets(d, c))).map((d) => d.id);
}
