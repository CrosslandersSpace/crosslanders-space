import { assetPath } from '../../contracts/assets.ts';
import type { PlaceId } from '../../waystation/places.ts';
import type { AssetSource } from './source.ts';

export type StillFile = { path: string; width: number; height: number };
/** Pictures of a view of the Waystation, the smaller ones first. A page is never missing because of them. */
export async function readStills(source: AssetSource, view: PlaceId | 'home'): Promise<StillFile[]> {
	const index = await source.index().catch(() => null);
	return (index?.waystation.stills[view] ?? []).map(({ file, width, height }) => ({ path: assetPath({ file, media: 'image/webp' }), width, height }));
}

export async function readScenery(source: AssetSource): Promise<string | null> {
	const index = await source.index().catch(() => null);
	const scenery = index?.waystation.scenery;
	return scenery ? assetPath({ file: scenery.file, media: 'application/gzip' }) : null;
}
