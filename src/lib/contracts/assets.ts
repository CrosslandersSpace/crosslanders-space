import type { EntityRef } from './web.ts';

/**
 * Files made from the game for this site: pictures, models and sounds. A file is named by its content, so it never
 * changes. The makers write one line for each into `assets.jsonl`; the pages read an index that is made from it.
 */
export const DIFFERENCES = ['surface_marks', 'pattern', 'foliage_texture', 'metal', 'glow', 'glass', 'water', 'movement', 'season_colour'] as const;
/** In what a model is known to look other than in the game. */
export type Difference = (typeof DIFFERENCES)[number];
export type Point = [x: number, y: number, z: number];
/** A place that a dye colours. `item`: all of it. `accent`: the second one. `part-N`: a raw number of the game files. */
export type DyePlace = 'item' | 'accent' | `part-${number}`;

type File = { about: EntityRef; file: string; bytes: number };
export type ModelLine = File & {
	use: 'model';
	media: 'model/gltf-binary';
	triangles: number;
	/** Metres, Y up, the front to +Z. */
	box: [least: Point, most: Point];
	/** `material`: its number in the model. Its strip of colours is replaced. */
	dye: { place: DyePlace; material: number }[];
	/** The name of the skeleton that it is made for, for what a person wears. */
	skeleton: string | null;
	differs: Difference[];
};
export type DyeLine = File & { use: 'dye'; media: 'image/png'; width: number; height: number };
export type SoundLine = File & { use: 'audio'; media: 'audio/mpeg' | 'audio/mp4' | 'audio/ogg'; seconds: number };
export type PictureLine = File & { use: 'picture'; media: 'image/webp' | 'image/png'; width: number; height: number };
export type AssetLine = ModelLine | DyeLine | SoundLine | PictureLine;

const ENDINGS = { 'model/gltf-binary': 'glb', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' } as const satisfies Record<AssetLine['media'], string>;
export type Media = keyof typeof ENDINGS;
const MEDIA: Record<AssetLine['use'], readonly Media[]> = {
	model: ['model/gltf-binary'],
	dye: ['image/png'],
	audio: ['audio/mpeg', 'audio/mp4', 'audio/ogg'],
	picture: ['image/webp', 'image/png']
};

/** `3f/3f…e1.glb`, in the folder of the makers, in every store and in the address. */
export const placeOfFile = ({ file, media }: { file: string; media: Media }) => `${file.slice(0, 2)}/${file}.${ENDINGS[media]}`;
export const assetPath = (asset: { file: string; media: Media }) => `/assets/${placeOfFile(asset)}`;
/** null: no file can be called that. */
export function readPlace(folder: string, name: string): { file: string; media: Media } | null {
	const [, file, ending] = /^([0-9a-f]{64})\.(\w+)$/.exec(name) ?? [];
	const media = (Object.keys(ENDINGS) as Media[]).find((m) => ENDINGS[m] === ending);
	return file && media && file.startsWith(folder) && folder.length === 2 ? { file, media } : null;
}

const isCount = (value: unknown, most = 2 ** 31): value is number => Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= most;
const isPoint = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n));
type Raw = Record<string, unknown>;

/** What is wrong with a line. Nothing of it is shown to readers. */
export function problemOfLine(line: unknown): string | null {
	const l = (line ?? {}) as Raw;
	const about = (l.about ?? {}) as Raw;
	if (typeof l.use !== 'string' || !Object.hasOwn(MEDIA, l.use)) return 'use';
	if (!MEDIA[l.use as AssetLine['use']].includes(l.media as Media)) return 'media';
	if (typeof l.file !== 'string' || !/^[0-9a-f]{64}$/.test(l.file)) return 'file';
	if (!isCount(l.bytes, 25 * 1024 * 1024)) return 'bytes';
	if (typeof about.type !== 'string' || typeof about.id !== 'string') return 'about';
	if (l.use === 'audio') return typeof l.seconds === 'number' && l.seconds > 0 ? null : 'seconds';
	if (l.use !== 'model') return isCount(l.width, 4096) && isCount(l.height, 4096) ? null : 'size';
	if (!isCount(l.triangles, 200_000)) return 'triangles';
	const box = l.box as unknown[];
	if (!Array.isArray(box) || box.length !== 2 || !box.every(isPoint) || (box as Point[])[0]!.some((n, i) => n > (box as Point[])[1]![i]!)) return 'box';
	if (!Array.isArray(l.dye) || !(l.dye as Raw[]).every((d) => /^(item|accent|part-\d+)$/.test(String(d.place)) && Number.isSafeInteger(d.material) && (d.material as number) >= 0)) return 'dye';
	if (l.skeleton !== null && typeof l.skeleton !== 'string') return 'skeleton';
	return Array.isArray(l.differs) && l.differs.every((d) => (DIFFERENCES as readonly unknown[]).includes(d)) ? null : 'differs';
}

/** What the pages read. Things by `type|id`. The dyes stand apart, with what conditions ask of them. */
export type AssetIndex = {
	models: Record<string, ModelLine[]>;
	sounds: Record<string, SoundLine[]>;
	pictures: Record<string, PictureLine[]>;
	/** `labels`: the numbers of the tags that the dye has, in the release of the index. */
	dyes: { id: string; file: string; labels: number[] }[];
};
export const NO_ASSETS: AssetIndex = { models: {}, sounds: {}, pictures: {}, dyes: [] };

/** `labelsOf`: of a dye, or null if the release does not have the thing or readers may not see it. Such a line is left out. */
export function indexOf(lines: AssetLine[], labelsOf: (ref: EntityRef) => number[] | null): { index: AssetIndex; leftOut: number } {
	const index: AssetIndex = { models: {}, sounds: {}, pictures: {}, dyes: [] };
	let leftOut = 0;
	for (const line of lines) {
		const labels = labelsOf(line.about);
		const key = `${line.about.type}|${line.about.id}`;
		if (!labels) leftOut++;
		else if (line.use === 'dye') index.dyes.push({ id: line.about.id, file: line.file, labels });
		else if (line.use === 'model') (index.models[key] ??= []).push(line);
		else if (line.use === 'audio') (index.sounds[key] ??= []).push(line);
		else (index.pictures[key] ??= []).push(line);
	}
	return { index, leftOut };
}
