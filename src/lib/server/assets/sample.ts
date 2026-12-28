import { indexOf, placeOfFile, type AssetLine, type Media } from '../../contracts/assets.ts';
import { labelsOfDye } from '../../models/labels.ts';
import { model, strip, type Block } from '../../models/make.ts';
import { sample } from '../read-model/sample.ts';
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

async function make() {
	const files = new Map<string, Uint8Array<ArrayBuffer>>();
	const keep = async <M extends Media>(bytes: Uint8Array<ArrayBuffer>, media: M) => {
		const file = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
		files.set(placeOfFile({ file, media }), bytes);
		return { file, media, bytes: bytes.length };
	};
	const { bytes, triangles, box } = model(LAMP, [strip(shades(140, 96, 60)), strip(shades(250, 214, 130))]);
	const lines: AssetLine[] = [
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
