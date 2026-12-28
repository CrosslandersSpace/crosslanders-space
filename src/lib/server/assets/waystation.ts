import { assetPath } from '../../contracts/assets.ts';
import type { PlaceId } from '../../waystation/places.ts';
import { SET_IDS, type SetId } from '../../waystation/sets.ts';
import type { AssetSource } from './source.ts';

export type StillFile = { path: string; width: number; height: number };
/** Pictures of a view of the Waystation, the smaller ones first. A page is never missing because of them. */
export async function readStills(source: AssetSource, view: PlaceId | 'home'): Promise<StillFile[]> {
	const index = await source.index().catch(() => null);
	return (index?.waystation.stills[view] ?? []).map(({ file, width, height }) => ({ path: assetPath({ file, media: 'image/webp' }), width, height }));
}

/** The models of the living scene: those of the first view, and what comes after them. */
export async function readScenery(source: AssetSource): Promise<{ first: string | null; detail: string | null }> {
	const { scenery, detail } = (await source.index().catch(() => null))?.waystation ?? {};
	const path = (one: { file: string } | null | undefined) => (one ? assetPath({ file: one.file, media: 'application/gzip' }) : null);
	return { first: path(scenery), detail: path(detail) };
}

/** The sets of furniture for the garden, and where each lies: null for the first, which comes with the scene. One that is not made is left out. */
export async function readSets(source: AssetSource): Promise<{ id: SetId; path: string | null }[]> {
	const made = (await source.index().catch(() => null))?.waystation.sets ?? {};
	return SET_IDS.flatMap((id, i): { id: SetId; path: string | null }[] => (i === 0 ? [{ id, path: null }] : id in made ? [{ id, path: assetPath({ file: made[id]!.file, media: 'application/gzip' }) }] : []));
}
