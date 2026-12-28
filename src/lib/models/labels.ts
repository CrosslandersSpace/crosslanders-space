import type { EntityRef, WebEntity } from '../contracts/web.ts';

/** The tags of a dye by their numbers; none for anything else. null: it is not there. */
export function labelsOfDye(entities: WebEntity[], { type, id }: EntityRef): number[] | null {
	const found = entities.find((e) => e.type === type && e.id === id);
	if (!found) return null;
	const settings = found.type === 'item' ? (found.systems?.dye ?? []) : [];
	return [...new Set(settings.flatMap((s) => s.dyeing.value?.dye ?? []).flatMap((l) => ('label' in l ? [l.label] : [])))];
}
