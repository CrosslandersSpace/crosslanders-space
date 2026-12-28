import type { EntityRef } from './web.ts';

/**
 * Files made from the game for this site: pictures, models and sounds. A file is named by its content, so it never
 * changes. The makers write one line for each into `assets.jsonl`; the pages read an index that is made from it.
 */
export const DIFFERENCES = ['surface_marks', 'pattern', 'foliage_texture', 'metal', 'glow', 'glass', 'water', 'movement', 'season_colour', 'painting', 'marking_colour', 'pattern_place', 'light'] as const;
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
	/** Of what a person wears, with the rest below. */
	slot?: string;
	/** Parts of the body that it stands for. Two with a common part exclude each other. */
	covers?: string[];
	/** Not seen in the game but read from the files. */
	covers_state?: 'inferred' | 'confirmed_source';
	/** Of hair: what stands for it under a hat. */
	with_hat?: Pick<ModelLine, 'file' | 'bytes' | 'triangles' | 'dye' | 'skin'>;
	/** Worn at the start. */
	default?: boolean;
	/** Number of the material that is bare skin. */
	skin?: number | null;
	/** Of a head: number of the layer that a `MarkingLine` replaces. */
	marking?: number;
	/** Numbers of the materials that take the pattern of the dye instead of its strip. */
	pattern?: number[];
	/** Other forms of the same thing: 2, 3 … The one without a number is the thing itself. */
	variant?: number;
	/** `unfinished`: a part of it is not known, and it is not shown. */
	state?: 'made' | 'unfinished';
};
/** Why a thing has no model. */
export type NoModelLine = { about: EntityRef; use: 'no_model'; reason: string };
/** The joints of a person in one pose. `about.id` names it. */
export type PoseLine = Omit<File, 'about'> & { about: { type: 'avatar'; id: string }; use: 'pose'; media: 'model/gltf-binary' };
/** A colour of skin, linear. It has no file. */
export type SkinLine = { about: EntityRef; use: 'skin'; rgb: Point };
export type DyeLine = File & { use: 'dye'; media: 'image/png'; width: number; height: number;
	pattern?: { file: string; bytes: number };
	/** It has a second colour, which is not in the strip. */
	accent?: boolean;
};
export type SoundLine = File & { use: 'audio'; media: 'audio/mpeg' | 'audio/mp4' | 'audio/ogg'; seconds: number };
export type PictureLine = File & { use: 'picture'; media: 'image/webp' | 'image/png'; width: number; height: number };
/** A layer for the face, in the place of `ModelLine.marking`. */
export type MarkingLine = File & { use: 'marking'; media: 'image/png'; width: number; height: number };
export type AssetLine = ModelLine | DyeLine | SoundLine | PictureLine | MarkingLine;
export type AnyLine = AssetLine | AvatarLine | NoModelLine | BodyLine;
/** Of the figure that wears things. `ModelLine` can be of it too: a part of the body for where nothing is worn. */
export type AvatarLine = PoseLine | SkinLine;

const ENDINGS = { 'model/gltf-binary': 'glb', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' } as const satisfies Record<AssetLine['media'], string>;
export type Media = keyof typeof ENDINGS;
const MEDIA: Record<AssetLine['use'], readonly Media[]> = {
	model: ['model/gltf-binary'],
	dye: ['image/png'],
	audio: ['audio/mpeg', 'audio/mp4', 'audio/ogg'],
	picture: ['image/webp', 'image/png'],
	marking: ['image/png']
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

export type BodyLine = Omit<ModelLine, 'about'> & { about: { type: 'avatar'; id: string } };
export const isBody = (line: AnyLine): line is BodyLine => line.use === 'model' && line.about.type === 'avatar';
function problemOfAvatar(l: Raw, about: Raw): string | null {
	if (l.use === 'skin') return about.type !== 'item' || typeof about.id !== 'string' ? 'about' : isPoint(l.rgb) && (l.rgb as Point).every((n) => n >= 0 && n <= 1) ? null : 'rgb';
	if (about.type !== 'avatar' || !/^[a-z0-9_-]{1,40}$/.test(String(about.id))) return 'about';
	return l.media !== 'model/gltf-binary' ? 'media' : typeof l.file !== 'string' || !/^[0-9a-f]{64}$/.test(l.file) ? 'file' : isCount(l.bytes, 25 * 1024 * 1024) ? null : 'bytes';
}

const isMaterial = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isFile = (value: Raw) => /^[0-9a-f]{64}$/.test(String(value.file)) && isCount(value.bytes, 25 * 1024 * 1024);
const isDye = (value: unknown) => Array.isArray(value) && (value as Raw[]).every((d) => /^(item|accent|part-\d+)$/.test(String(d.place)) && isMaterial(d.material));

/** What is wrong with a line. Nothing of it is shown to readers. */
export function problemOfLine(line: unknown): string | null {
	const l = (line ?? {}) as Raw;
	const about = (l.about ?? {}) as Raw;
	if (l.use === 'no_model') return typeof about.type === 'string' && typeof about.id === 'string' ? null : 'about';
	if (l.use === 'pose' || l.use === 'skin') return problemOfAvatar(l, about);
	if (typeof l.use !== 'string' || !Object.hasOwn(MEDIA, l.use)) return 'use';
	if (!MEDIA[l.use as AssetLine['use']].includes(l.media as Media)) return 'media';
	if (typeof l.file !== 'string' || !/^[0-9a-f]{64}$/.test(l.file)) return 'file';
	if (!isCount(l.bytes, 25 * 1024 * 1024)) return 'bytes';
	if (typeof about.type !== 'string' || typeof about.id !== 'string') return 'about';
	if (l.use === 'audio') return typeof l.seconds === 'number' && l.seconds > 0 ? null : 'seconds';
	const more = l.pattern as Raw | undefined;
	if (l.use === 'dye' && more && !isFile(more)) return 'pattern';
	if (l.use !== 'model') return isCount(l.width, 4096) && isCount(l.height, 4096) ? null : 'size';
	if (!isCount(l.triangles, 200_000)) return 'triangles';
	const box = l.box as unknown[];
	if (!Array.isArray(box) || box.length !== 2 || !box.every(isPoint) || (box as Point[])[0]!.some((n, i) => n > (box as Point[])[1]![i]!)) return 'box';
	if (!isDye(l.dye)) return 'dye';
	if (l.skeleton !== null && typeof l.skeleton !== 'string') return 'skeleton';
	if (l.slot !== undefined && typeof l.slot !== 'string') return 'slot';
	if (l.covers !== undefined && !(Array.isArray(l.covers) && l.covers.every((c) => typeof c === 'string'))) return 'covers';
	if (l.skin !== undefined && l.skin !== null && !isMaterial(l.skin)) return 'skin';
	if (l.pattern !== undefined && !(Array.isArray(l.pattern) && l.pattern.every(isMaterial))) return 'pattern';
	if (l.variant !== undefined && !isCount(l.variant, 1000)) return 'variant';
	if (l.state !== undefined && l.state !== 'made' && l.state !== 'unfinished') return 'state';
	if (l.marking !== undefined && !isMaterial(l.marking)) return 'marking';
	const hat = l.with_hat as Raw | undefined;
	if (hat && !(isFile(hat) && isDye(hat.dye))) return 'with_hat';
	return Array.isArray(l.differs) && l.differs.every((d) => (DIFFERENCES as readonly unknown[]).includes(d)) ? null : 'differs';
}

/** What the pages read. Things by `type|id`. The dyes stand apart, with what conditions ask of them. */
export type AssetIndex = {
	models: Record<string, ModelLine[]>;
	sounds: Record<string, SoundLine[]>;
	pictures: Record<string, PictureLine[]>;
	/** `labels`: the numbers of the tags that the dye has, in the release of the index. */
	dyes: { id: string; file: string; labels: number[]; pattern: string | null; accent: boolean }[];
	/** What clothing is shown on. Of the poses `rest` is the one that all clothing is made in. */
	poses: { id: string; file: string; bytes: number }[];
	skins: { id: string; rgb: Point }[];
	markings: { id: string; file: string }[];
	/** Worn where nothing else is, the better ones first: what everybody has at the start, the bare body, a head. */
	fills: (ModelLine | BodyLine)[];
};
export const NO_ASSETS: AssetIndex = { models: {}, sounds: {}, pictures: {}, dyes: [], poses: [], skins: [], markings: [], fills: [] };

/** `labelsOf`: of a dye, or null if the release does not have the thing or readers may not see it. Such a line is left out. */
export function indexOf(lines: AnyLine[], labelsOf: (ref: EntityRef) => number[] | null): { index: AssetIndex; leftOut: number } {
	const index: AssetIndex = { models: {}, sounds: {}, pictures: {}, dyes: [], poses: [], skins: [], markings: [], fills: [] };
	const bodies: BodyLine[] = [];
	const heads: ModelLine[] = [];
	let leftOut = 0;
	for (const { ...line } of lines) {
		if (line.use === 'pose') index.poses.push({ id: line.about.id, file: line.file, bytes: line.bytes });
		else if (isBody(line)) bodies.push(line);
		if (line.use === 'pose' || line.use === 'no_model' || isBody(line) || (line.use === 'model' && line.state === 'unfinished')) continue;
		const labels = labelsOf(line.about);
		const key = `${line.about.type}|${line.about.id}`;
		if (!labels) leftOut++;
		else if (line.use === 'dye') index.dyes.push({ id: line.about.id, file: line.file, labels, pattern: line.pattern?.file ?? null, accent: line.accent ?? false });
		else if (line.use === 'skin') index.skins.push({ id: line.about.id, rgb: line.rgb });
		else if (line.use === 'marking') index.markings.push({ id: line.about.id, file: line.file });
		else if (line.use === 'model') {
			if (line.default) index.fills.push(line);
			else if (line.covers?.includes('head')) heads.push(line);
			// A word of the makers. The pages go by what it covers.
			delete line.slot;
			(index.models[key] ??= []).push(line);
		}
		else if (line.use === 'audio') (index.sounds[key] ??= []).push(line);
		else (index.pictures[key] ??= []).push(line);
	}
	for (const forms of Object.values(index.models)) forms.sort((a, b) => (a.variant ?? 0) - (b.variant ?? 0));
	index.fills.push(...bodies, ...heads.slice(0, 1));
	return { index, leftOut };
}
