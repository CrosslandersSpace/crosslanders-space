import { indexOf, placeOfFile, type AnyLine, type Media } from '../../contracts/assets.ts';
import { labelsOfDye } from '../../models/labels.ts';
import { model, pose, strip, type Block } from '../../models/make.ts';
import { pack } from '../../waystation/pack.ts';
import type { Instrument, Score } from '../../contracts/songs.ts';
import { sample } from '../read-model/sample.ts';
import { SAMPLE_SOUNDS } from './sample-sounds.ts';
import type { AssetSource } from './source.ts';

const shades = (red: number, green: number, blue: number) =>
	Array.from({ length: 16 }, (_, i): [number, number, number] => [red, green, blue].map((c) => Math.round(c * (0.55 + (0.45 * i) / 15))) as [number, number, number]);

/** An invented lamp. */
const LAMP: Block[] = [
	{ least: [-0.3, 0, -0.3], most: [0.3, 0.08, 0.3], material: 0, colour: 4 },
	{ least: [-0.04, 0.08, -0.04], most: [0.04, 1.1, 0.04], material: 0, colour: 8 },
	{ least: [-0.25, 1.1, -0.25], most: [0.25, 1.5, 0.25], material: 1, colour: 15 },
	// It stands at the front, so that front and back can be told apart.
	{ least: [-0.05, 0.08, 0.2], most: [0.05, 0.16, 0.3], material: 1, colour: 6 }
];

/** An invented figure of blocks: hips, chest and head are joints, each above the one before. */
const JOINTS = [0.9, 0.35, 0.35];
const FIGURE: Record<string, Block[]> = {
	legs: [-1, 1].map((side) => ({ least: [side * 0.12 - 0.08, 0.12, -0.08], most: [side * 0.12 + 0.08, 0.95, 0.08], material: 0, colour: 0, joint: 0 })),
	feet: [-1, 1].map((side) => ({ least: [side * 0.12 - 0.08, 0, -0.08], most: [side * 0.12 + 0.08, 0.12, 0.2], material: 0, colour: 0, joint: 0 })),
	torso: [
		{ least: [-0.22, 0.95, -0.12], most: [0.22, 1.5, 0.12], material: 0, colour: 0, joint: 1 },
		{ least: [0.22, 1.36, -0.07], most: [0.7, 1.5, 0.07], material: 0, colour: 0, joint: 1 },
		{ least: [-0.7, 1.36, -0.07], most: [-0.22, 1.5, 0.07], material: 0, colour: 0, joint: 1 }
	],
	head: [{ least: [-0.13, 1.56, -0.13], most: [0.13, 1.86, 0.13], material: 0, colour: 0, joint: 2 }]
};

/** An invented tune: a scale up and down, with a stroke on each beat. */
const QUARTER = 480;
const TUNE = [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60, 60];
const SONG: Score = {
	version: 1,
	ppq: QUARTER,
	tempo: [0, 500_000, 8 * QUARTER, 400_000],
	end: 16 * QUARTER,
	parts: [
		{ part: 'melody', notes: TUNE.flatMap((note, i) => [i === 0 ? 0 : QUARTER, QUARTER - 60, note]) },
		{ part: 'bass', notes: [48, 53, 55, 48].flatMap((note, i) => [i === 0 ? 0 : 4 * QUARTER, 4 * QUARTER - 60, note]), bend: [0, 8192, 2 * QUARTER, 9000, 3 * QUARTER, 8192] },
		{ part: 'rhythm', notes: TUNE.flatMap((_, i) => [i === 0 ? 0 : QUARTER, 120, [36, 45, 42, 45][i % 4]!]) },
		{ part: 'special', notes: [0, QUARTER, 60] }
	]
};
const PIPE: Instrument = {
	version: 1,
	kind: 'waves',
	range: [48, 84],
	filters: [{ type: 'lowpass', frequency: 4000, gain: 0, q: 0 }],
	waves: [{ times: 1, gain: 0.8, shape: [[1, 0], [0.3, 90]] }, { times: 2, gain: 0.2, shape: 'triangle' }],
	attack: 0.01,
	decay: 0.1,
	hold: 0.6,
	release: 0.1,
	fall: 1,
	ease: 0.05,
	gain: 0.8
};
const STROKES: Instrument = {
	version: 1,
	kind: 'sounds',
	range: [36, 51],
	filters: [{ type: 'peaking', frequency: 400, gain: 2, width: 1 }],
	unpitched: true,
	strum: 0,
	fall: null,
	release: 0.2,
	mark: 0.05,
	banks: [{ file: 0, scale: 1, zones: [{ root: 36, takes: [[0.1, 0.25], [0.4, 0.25]] }, { root: 42, takes: [[0.7, 0.25]], gain: 0.8, dry: true }] }]
};

async function make() {
	const files = new Map<string, Uint8Array<ArrayBuffer>>();
	const keep = async <M extends Media>(bytes: Uint8Array<ArrayBuffer>, media: M) => {
		const file = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
		files.set(placeOfFile({ file, media }), bytes);
		return { file, media, bytes: bytes.length };
	};
	const { bytes, triangles, box } = model(LAMP, [strip(shades(140, 96, 60)), strip(shades(250, 214, 130))]);
	const lines: AnyLine[] = [
		{
			about: { type: 'item', id: '2' },
			use: 'model',
			...(await keep(bytes, 'model/gltf-binary')),
			triangles,
			box,
			dye: [{ place: 'item', material: 0 }, { place: 'accent', material: 1 }],
			skeleton: null,
			differs: ['surface_marks', 'glow']
		},
		{ about: { type: 'item', id: '1' }, use: 'dye', ...(await keep(strip(shades(70, 130, 220)), 'image/png')), width: 16, height: 1 }
	];
	// It has a switch, and light where its shade is.
	lines.push({ about: { type: 'item', id: '2' }, use: 'light', model: (lines[0] as { file: string }).file, switch: true, fade: 0.2, glow: [{ material: 1, slot: 15, on: 5, off: 0.3 }], lights: [{ at: [0, 1.3, 0], colour: [1, 0.86, 0.54], strength: 1, radius: 2.5, exponent: 1 }] });
	// An invented portrait: a few colours in a row.
	lines.push({ about: { type: 'character', id: '3' }, use: 'picture', ...(await keep(strip(shades(230, 150, 120)), 'image/png')), width: 16, height: 1 });
	const written = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
	const sounds = await keep(Uint8Array.from(atob(SAMPLE_SOUNDS), (c) => c.charCodeAt(0)), 'audio/mp4');
	lines.push(
		{ about: { type: 'item', id: '2' }, use: 'score', ...(await keep(written(SONG), 'application/json')), seconds: 7.2 },
		{ about: { type: 'item', id: '1' }, use: 'instrument', ...(await keep(written(PIPE), 'application/json')), beat: false, first: ['melody', 'bass'], sounds: [] },
		{ about: { type: 'item', id: '2' }, use: 'instrument', ...(await keep(written(STROKES), 'application/json')), beat: true, first: ['rhythm'], sounds: [{ file: sounds.file, bytes: sounds.bytes }] }
	);
	// The island without any thing on it.
	const packed = async (models: ReadonlyMap<string, Uint8Array>) => {
		const plain = new Blob([new Uint8Array(pack(models))]).stream();
		return keep(new Uint8Array(await new Response(plain.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()), 'application/gzip');
	};
	lines.push({ about: { type: 'waystation', id: 'home' }, use: 'scenery', ...(await packed(new Map())) }, { about: { type: 'waystation', id: 'home' }, use: 'detail', ...(await packed(new Map())) });
	const bend = { rest: 0, stand: 3, walk: 14 };
	const poses = await Promise.all(
		Object.entries(bend).map(async ([id, turn]) => ({ about: { type: 'avatar', id }, use: 'pose', ...(await keep(pose(JOINTS.map((up) => ({ up, turn }))), 'model/gltf-binary')) }) as const)
	);
	lines.push(...poses, { about: { type: 'avatar', id: 'skin-1' }, use: 'skin', rgb: [0.1, 0.03, 0.02] }, { about: { type: 'avatar', id: 'skin-2' }, use: 'skin', rgb: [0.6, 0.35, 0.2] });
	for (const [part, blocks] of Object.entries(FIGURE)) {
		const { bytes, ...measures } = model(blocks, [strip([[200, 190, 180]])], 1);
		lines.push({ about: { type: 'avatar', id: part }, use: 'model', ...(await keep(bytes, 'model/gltf-binary')), ...measures, dye: [], skin: 0, skeleton: poses[0]!.file, covers: [part], differs: [] });
	}
	// A set of furniture that is not made either: its places stay empty.
	lines.push({ about: { type: 'waystation', id: 'witch' }, use: 'set', ...(await packed(new Map())) });
	return { index: indexOf(lines, (ref) => labelsOfDye(sample.entities, ref)).index, files };
}
let made: ReturnType<typeof make> | undefined;

export const sampleAssets: AssetSource = {
	sample: true,
	index: async () => (await (made ??= make())).index,
	file: async (asked, range) => {
		const bytes = (await (made ??= make())).files.get(placeOfFile(asked));
		return bytes ? { body: range ? bytes.slice(range.from, range.to + 1) : bytes, size: bytes.length } : null;
	}
};
