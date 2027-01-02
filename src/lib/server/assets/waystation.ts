import { assetPath } from '../../contracts/assets.ts';
import type { PlaceId } from '../../waystation/places.ts';
import type { AssetSource } from './source.ts';

export type StillFile = { path: string; width: number; height: number };
/** For windows of four shapes. Of a place there are only the wide and the high ones. */
export type Stills = { wide: StillFile[]; broad: StillFile[]; tall: StillFile[]; high: StillFile[] };
/** Pictures of a view of the Waystation, the smaller ones first. A page is never missing because of them. */
export async function readStills(source: AssetSource, view: PlaceId | 'home'): Promise<Stills> {
	const index = await source.index('waystation').catch(() => null);
	const all = (index?.waystation.stills[view] ?? []).map(({ file, width, height }) => ({ path: assetPath({ file, media: 'image/webp' }), width, height }));
	const between = (least: number, most: number) => all.filter(({ width, height }) => width / height > least && width / height <= most);
	return { wide: between(1.5, Infinity), broad: between(1, 1.5), tall: between(0.8, 1), high: between(0, 0.8) };
}

/** The models of the living scene: those of the first view, and what comes after them. */
export async function readScenery(source: AssetSource): Promise<{ first: string | null; detail: string | null }> {
	const { scenery, detail } = (await source.index('waystation').catch(() => null))?.waystation ?? {};
	const path = (one: { file: string } | null | undefined) => (one ? assetPath({ file: one.file, media: 'application/gzip' }) : null);
	return { first: path(scenery), detail: path(detail) };
}
