import { assetPath } from '../../contracts/assets.ts';
import type { PlaceId } from '../../waystation/places.ts';
import type { AssetSource } from './source.ts';

export type StillFile = { path: string; width: number; height: number };
/** For a wide window and for a high one. */
export type Stills = { wide: StillFile[]; high: StillFile[] };
/** Pictures of a view of the Waystation, the smaller ones first. A page is never missing because of them. */
export async function readStills(source: AssetSource, view: PlaceId | 'home'): Promise<Stills> {
	const index = await source.index().catch(() => null);
	const all = (index?.waystation.stills[view] ?? []).map(({ file, width, height }) => ({ path: assetPath({ file, media: 'image/webp' }), width, height }));
	return { wide: all.filter((s) => s.width > s.height), high: all.filter((s) => s.width <= s.height) };
}

/** The models of the living scene: those of the first view, and what comes after them. */
export async function readScenery(source: AssetSource): Promise<{ first: string | null; detail: string | null }> {
	const { scenery, detail } = (await source.index().catch(() => null))?.waystation ?? {};
	const path = (one: { file: string } | null | undefined) => (one ? assetPath({ file: one.file, media: 'application/gzip' }) : null);
	return { first: path(scenery), detail: path(detail) };
}
