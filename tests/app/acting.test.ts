import { afterEach, describe, expect, it, vi } from 'vitest';
import { avatarOf } from '../../src/client/figure.ts';
import { assetPath, indexOf, problemOfLine } from '../../src/lib/contracts/assets.ts';
import { beatAt, cellAt } from '../../src/lib/models/acting.ts';
import { readModelFacts, readMotionFacts, readShown } from '../../src/lib/server/assets/shown.ts';
import type { AssetSource } from '../../src/lib/server/assets/source.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';

const named = (two: string) => two.repeat(32);
const [MOVES, REST, HEAD, BROWS, SHEET] = ['a1', 'a2', 'a3', 'a4', 'a5'].map(named) as [string, string, string, string, string];
const glb = (file: string, bytes = 10) => ({ file, media: 'model/gltf-binary', bytes });
const sheet = { file: SHEET, bytes: 5, width: 64, height: 64 };
const motion = { about: { type: 'item', id: '2' }, use: 'motion', ...glb(MOVES, 1000), skeleton: REST, roles: [{ at: [0, 0, 0], turn: 0 }, { at: [0, 0, 0.7], turn: 180 }], box: [[-1, 0, -1], [1, 2, 2]], view: 65, lacks: ['effects', 'sound'] };
const face = { about: { type: 'avatar', id: 'face' }, use: 'face', model: HEAD, eyes: { ...sheet, material: 3 }, mouth: { ...sheet, material: 2 }, brows: { file: BROWS, bytes: 7, left: sheet, right: sheet } };

describe('the line of a movement', () => {
	it('is accepted as agreed, also with one figure and with nothing missing', () => {
		expect([motion, { ...motion, roles: [motion.roles[0]], view: undefined, lacks: [] }, face].map(problemOfLine)).toEqual([null, null, null]);
	});
	it.each<[string, object]>([
		['about', { about: { type: 'avatar', id: '2' } }],
		['file', { file: 'x' }],
		['media', { media: 'image/png' }],
		['skeleton', { skeleton: null }],
		['roles', { roles: [] }],
		['roles', { roles: [{ at: [0, 0], turn: 0 }] }],
		['roles', { roles: [{ at: [0, 0, 0], turn: 'left' }] }],
		['box', { box: [[1, 0, 0], [0, 1, 1]] }],
		['view', { view: 400 }],
		['lacks', { lacks: ['taste'] }],
		['lacks', { lacks: undefined }]
	])('is refused for its %s', (what, change) => expect(problemOfLine({ ...motion, ...change })).toBe(what));
	it.each<[string, object]>([
		['about', { about: { type: 'item', id: '2' } }],
		['model', { model: 'x' }],
		['eyes', { eyes: sheet }],
		['mouth', { mouth: { ...sheet, material: 1, file: 'x' } }],
		['brows', { brows: { ...face.brows, right: undefined } }]
	])('of a face is refused for its %s', (what, change) => expect(problemOfLine({ ...face, ...change })).toBe(what));
});

describe('what is seen at a time', () => {
	it('is the beginning, the loop for some rounds, the end and a rest, and then all of it again', () => {
		const lengths = { enter: 1, loop: 2, exit: 1 };
		expect([0.5, 1.5, 3.5, 6.9, 7.25, 8.5].map((t) => beatAt(t, lengths))).toEqual([
			{ beat: 'enter', at: 0.5 },
			{ beat: 'loop', at: 0.5 },
			{ beat: 'loop', at: 0.5 },
			{ beat: 'loop', at: expect.closeTo(1.9) },
			{ beat: 'exit', at: 0.25 },
			{ beat: 'exit', at: 1 }
		]);
		expect(beatAt(8.8 + 0.5, lengths)).toEqual({ beat: 'enter', at: expect.closeTo(0.5) });
	});
	it('goes on without an end if the movement has none', () => {
		expect([1000.5, 1001.5].map((t) => beatAt(t, { loop: 2 }))).toEqual([{ beat: 'loop', at: 0.5 }, { beat: 'loop', at: 1.5 }]);
		expect(beatAt(100, { enter: 1, loop: 4 })).toEqual({ beat: 'loop', at: 3 });
	});
	it('stays at the last picture for a moment if it happens once', () => {
		expect([1, 2.5, 3].map((t) => beatAt(t, { enter: 2 }))).toEqual([{ beat: 'enter', at: 1 }, { beat: 'enter', at: 2 }, { beat: 'enter', at: expect.closeTo(0.2) }]);
		expect(beatAt(2.5, { enter: 2, exit: 1 })).toEqual({ beat: 'exit', at: 0.5 });
	});
	it('has the face of the last step, and the first picture where nothing is said', () => {
		const steps: [number, number, number][] = [[0, 1, 2], [0.5, 3, 0]];
		expect([0, 0.49, 0.5, 9].map((t) => cellAt(steps, t))).toEqual([[1, 2], [1, 2], [3, 0], [3, 0]]);
		expect(cellAt(undefined, 1)).toEqual([0, 0]);
	});
});

describe('a gesture on the server', () => {
	const pose = (id: string, file: string) => ({ about: { type: 'avatar', id }, use: 'pose', ...glb(file) });
	const part = (id: string, covers: string[], file: string) => ({ about: { type: 'avatar', id }, use: 'model', ...glb(file, 100), triangles: 1, box: [[0, 0, 0], [1, 1, 1]], dye: [], skeleton: REST, covers, differs: [] });
	const all: object[] = [pose('rest', REST), pose('stand', named('b1')), part('head', ['head'], HEAD), part('body', ['torso', 'legs', 'feet'], named('b2')), motion, face];
	const source = (lines: object[]): AssetSource => ({ sample: true, index: async () => indexOf(lines as never, () => []).index, file: async () => null });
	const shown = (lines: object[]) => sampleReader.read((s) => readShown(s, source(lines), '2', 'en'));

	it('comes with the figure, the places of both, and the face of the head that the figure has', async () => {
		const { acting, models, person } = (await shown(all))!;
		expect(models).toEqual([]);
		expect(person!.fills).toHaveLength(2);
		const at = (file: string) => assetPath({ file, media: 'model/gltf-binary' });
		expect(acting).toMatchObject({ path: at(MOVES), roles: motion.roles, view: 65, lacks: ['effects', 'sound'], face: { model: at(HEAD), eyes: { material: 3 }, mouth: { material: 2 }, brows: { path: at(BROWS) } } });
		expect((await shown(all.filter((l) => l !== face)))!.acting!.face).toBeNull();
	});
	it('says how large it is and what is missing, and nothing without a figure on the same joints', async () => {
		expect(await readMotionFacts(source(all), '2')).toMatchObject({ bytes: 1000 + 200 + 20, worn: true, acting: { roles: 2, lacks: ['effects', 'sound'] } });
		expect(await readMotionFacts(source(all), '1')).toBeNull();
		expect(await readMotionFacts(source(all.slice(2)), '2')).toBeNull();
		expect(await readMotionFacts(source([...all.slice(0, 4), { ...motion, skeleton: named('ff') }]), '2')).toBeNull();
		expect(await readModelFacts(source(all), '2')).toBeNull();
	});
});

describe('whose avatar it is', () => {
	afterEach(() => vi.unstubAllGlobals());
	it('is the standard one in the colour that the reader has chosen, and always the standard one for the other', () => {
		vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ pose: 'walk', skin: 'skin-2' }) });
		expect(avatarOf('reader')).toEqual({ skin: 'skin-2' });
		expect(avatarOf('other')).toEqual({ skin: null });
	});
	it('is the standard one where nothing is kept', () => {
		vi.stubGlobal('localStorage', { getItem: () => null });
		expect(avatarOf('reader')).toEqual({ skin: null });
	});
});
