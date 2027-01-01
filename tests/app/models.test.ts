import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetPath, indexOf, NO_ASSETS, placeOfFile, problemOfLine, readPlace, type AssetLine, type Emitter, type Point } from '../../src/lib/contracts/assets.ts';
import type { Dye } from '../../src/lib/contracts/details.ts';
import { dyesFor } from '../../src/lib/models/dyes.ts';
import { bandsOf, birthsOf, curveAt, type Field, lengthOf, particlesOf, reachOf, wayAt, wentTo } from '../../src/viewer/particles.ts';
import { rippled, swayed } from '../../src/viewer/moving.ts';
import { parted, swungAt } from '../../src/viewer/turning.ts';
import { LIFT, NEAR, otherSide, readLook, START, START_BELOW, START_PERSON, turned, writeLook, type Look } from '../../src/lib/models/scene.ts';
import { dyedShare, dyedSide, type Face } from '../../src/lib/models/side.ts';
import { filesOf, wear } from '../../src/lib/models/outfit.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { nameOfThing, readDyeSample, readLooks, readModelFacts, readPictures, readShown, readWardrobe } from '../../src/lib/server/assets/shown.ts';
import { type AssetSource, giveFile, noAssets, readRange } from '../../src/lib/server/assets/source.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { model, strip } from '../../src/lib/models/make.ts';
import { type Calendar, CALENDAR, coloursIn, GRADES, inSeason, isSeasonTable, problemOfCalendar, SEASON_NAMES, seasonAt, type SeasonName } from '../../src/lib/season.ts';
import { forPage } from '../../src/lib/server/assets/season.ts';
import { packed, unpacked } from '../../src/lib/test-site/pictures.ts';
import { bellsOf, BLOOM, DIM, held, lightOn, lit, measured, NIGHTS, OWN, reaches, shiningAt, spreads, STRONG, wavingAt } from '../../src/viewer/light.ts';
import { withoutCovered } from '../../tools/assets/fewer.ts';
import { readAssets, type Release } from '../../tools/assets/read.ts';
import { tooMuch } from '../../tools/test-site/build.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';

const FILE = 'ab'.repeat(32);
const line = { about: { type: 'item', id: '2' }, use: 'model', file: FILE, media: 'model/gltf-binary', bytes: 9, triangles: 3, box: [[0, 0, 0], [1, 1, 1]], dye: [{ place: 'part-3', material: 0 }], skeleton: null, differs: ['glow'] };

describe('the line of a file', () => {
	it('is accepted as agreed', () => {
		expect(problemOfLine(line)).toBeNull();
		expect(problemOfLine({ about: line.about, use: 'dye', file: FILE, media: 'image/png', bytes: 9, width: 16, height: 1 })).toBeNull();
		expect(problemOfLine({ about: line.about, use: 'audio', file: FILE, media: 'audio/mpeg', bytes: 9, seconds: 61.5 })).toBeNull();
	});
	it('of a person is known too: poses, colours of skin, and what is worn', () => {
		const pose = { about: { type: 'avatar', id: 'stand' }, use: 'pose', file: FILE, media: 'model/gltf-binary', bytes: 9 };
		const skin = { about: { type: 'avatar', id: 'skin-1' }, use: 'skin', rgb: [0.5, 0.4, 0.3] };
		expect([pose, skin, { ...line, slot: 'hat', covers: ['hair'], covers_state: 'inferred', skin: null }].map(problemOfLine)).toEqual([null, null, null]);
		expect([{ ...pose, media: 'image/png' }, { ...skin, rgb: [2, 0, 0] }, { ...skin, about: line.about }, { ...line, covers: 'hair' }].map(problemOfLine)).toEqual(['media', 'rgb', 'about', 'covers']);
		const { index } = indexOf([pose, skin] as never, () => null);
		expect([index.poses, index.skins]).toEqual([[{ id: 'stand', file: FILE, bytes: 9 }], [{ id: 'skin-1', rgb: [0.5, 0.4, 0.3] }]]);
	});
	it.each<[string, object]>([
		['use', { use: 'font' }],
		['media', { media: 'text/html' }],
		['file', { file: '../secret' }],
		['bytes', { bytes: 26 * 1024 * 1024 }],
		['about', { about: { type: 'item', id: 2 } }],
		['triangles', { triangles: 0 }],
		['box', { box: [[2, 0, 0], [1, 1, 1]] }],
		['own_box', { own_box: [[0, 0, 0], [0, 0]] }],
		['dye', { dye: [{ place: 'hat', material: 0 }] }],
		['skeleton', { skeleton: 4 }],
		['state', { state: 'unfinished' }],
		['stage', { stage: 'withered' }],
		['rarity', { rarity: 'gold' }],
		['variant', { variant: 0 }],
		['pattern', { pattern: ['x'] }],
		['glow', { glow: { slots: [32], times: 4 } }],
		['glow', { glow: { slots: [], times: 4 } }],
		['glow', { glow: { slots: [14], times: 0 } }],
		['with_hat', { with_hat: { file: 'x' } }],
		['differs', { differs: ['something'] }]
	])('is refused for its %s', (what, change) => expect(problemOfLine({ ...line, ...change })).toBe(what));

	const lamp = { about: line.about, use: 'light', model: FILE, switch: true, fade: 0.2, glow: [{ material: 1, slot: 7, on: 15, off: 0.3 }], lights: [{ kind: 'normal', at: [0, 1, 0], at_from: 'point', colour: [1, 0.9, 0.5], strength: 1, radius: 2.5, exponent: 1 }], flames: [{ kind: 'candle', at: [0, 1, 0] }] };
	const picture = { file: FILE, media: 'image/webp', bytes: 9, size: [8, 8] };
	const flame = { about: { type: 'effect', id: 'candle' }, use: 'flame', kind: 'candle', shape: picture, noise: picture, bands: [{ to: 1, rgba: [1, 2, 3, 255] }], top: [1, 1, 1], bottom: [2, 2, 2], noise_scale: 0.5, size: [0.1, 0.2], erode: 1, speed: 0.5, stands_on_point: true };
	it('of a lamp or a flame is known, and refused where a number cannot be', () => {
		expect([lamp, { ...lamp, fade: null, lights: undefined, flames: undefined }, flame].map(problemOfLine)).toEqual([null, null, null]);
		expect([{ ...lamp, model: 'x' }, { ...lamp, switch: 1 }, { ...lamp, fade: -1 }, { ...lamp, glow: [{ material: 1 }] }, { ...lamp, lights: [{ ...lamp.lights[0], radius: 0 }] }, { ...lamp, flames: [{ kind: 'spark', at: [0, 0, 0] }] }].map(problemOfLine)).toEqual(['model', 'switch', 'fade', 'glow', 'lights', 'flames']);
		expect([{ ...flame, kind: 'spark' }, { ...flame, noise: { ...picture, media: 'image/png' } }, { ...flame, bands: [] }, { ...flame, top: [-1, 0, 0] }, { ...flame, erode: null }, { ...flame, stands_on_point: false }, { ...flame, size: [0, 1] }].map(problemOfLine)).toEqual(['about', 'noise', 'bands', 'colour', 'noise', 'stands_on_point', 'size']);
	});
	it('of a lamp may say how its light comes and goes', () => {
		const waves = [[0.5, 1], [0.2, 9]] as [number, number][];
		const fire = { ...lamp, lights: [{ ...lamp.lights[0], waves }] };
		expect(problemOfLine(fire)).toBeNull();
		expect(indexOf([fire as never], () => []).index.lamps[FILE]!.lights[0]!.waves).toEqual(waves);
		expect([[[2, 1]], [[0.5]], 'x'].map((wrong) => problemOfLine({ ...lamp, lights: [{ ...lamp.lights[0], waves: wrong }] }))).toEqual(['lights', 'lights', 'lights']);
		expect([wavingAt(0, waves), wavingAt(7), wavingAt(Math.PI / 2, waves)]).toEqual([1, 1, expect.closeTo(1.5 * 1.2)]);
	});
	it('of a lamp is found by the file of its model, without the words of the makers', () => {
		const { index } = indexOf([lamp as never, flame as never], () => []);
		expect(index.lamps[FILE]!.lights).toEqual([{ at: [0, 1, 0], colour: [1, 0.9, 0.5], strength: 1, radius: 2.5, exponent: 1 }]);
		expect(Object.keys(index.flames.candle!)).not.toContain('about');
	});
	const placed = [{ at: [0, 1, 0], colour: [1, 0.5, 0], strength: 8, radius: 3, spot: { direction: [0, -1, 0], inner: 20, outer: 30 }, on: { strength: [[0.2, 0], [0.9, 8]], colour: [[0, [1, 1, 1]]] } }];
	it('of a lamp may have lights of the thing itself', () => {
		expect(problemOfLine({ ...lamp, placed })).toBeNull();
		expect(indexOf([{ ...lamp, placed } as never], () => []).index.lamps[FILE]!.placed).toEqual(placed);
		expect(indexOf([lamp as never], () => []).index.lamps[FILE]).not.toHaveProperty('placed');
		for (const wrong of [{ at: [0, 1] }, { radius: 0 }, { strength: -1 }, { spot: { direction: [0, 0, 0], inner: 1, outer: 2 } }, { spot: { direction: [0, 1, 0] } }, { on: { strength: [] } }]) expect(problemOfLine({ ...lamp, placed: [{ ...placed[0], ...wrong }] })).toBe('placed');
		expect(problemOfLine({ ...lamp, placed: [placed[0], placed[0], placed[0]] })).toBe('placed');
	});
	const PICTURES = { flame: { file: FILE, media: 'image/webp', bytes: 9 }, noise: { file: FILE, media: 'image/webp', bytes: 9 }, gradient: { file: FILE, media: 'image/webp', bytes: 9 } };
	const part = { look: 'flame', spawn: [{ rate: 5 }], life: [1, 2], start: [0, 0, 0], colour: [1, 1, 1], wide: [0.2, 0.4] };
	const burning = { about: { type: 'effect', id: 'hearth' }, use: 'particles', when: 'on', kind: 'candle', pictures: PICTURES, parts: [part] };
	it('of particles is known, and refused where a phone could not draw them', () => {
		expect([burning, { ...burning, when: 'always', kind: undefined, things: { 2: [0, 1, 0] } }, { ...burning, parts: [{ ...part, spawn: [{ at: 0, count: 1 }], life: null }] }].map(problemOfLine)).toEqual([null, null, null]);
		expect([{ when: 'soon' }, { kind: 'spark' }, { things: { 2: [0, 1, 0] } }, { about: line.about }, { pictures: { flame: PICTURES.flame } }, { pictures: { ...PICTURES, noise: { ...PICTURES.noise, media: 'image/png' } } }, { parts: [] }].map((change) => problemOfLine({ ...burning, ...change }))).toEqual(['when', 'at', 'at', 'about', 'parts', 'pictures', 'parts']);
		for (const wrong of [{ look: 'toString' }, { spawn: [{ rate: 500 }] }, { spawn: [{ at: 0, every: 1, count: 1 }] }, { life: null }, { life: [1, 60] }, { wide: [2, 1] }, { start: [0] }, { size_curve: { from: 1, to: 0, values: [1] } }, { cone: { speed: 1 } }, { stands: 1 }]) expect(problemOfLine({ ...burning, parts: [{ ...part, ...wrong }] }), JSON.stringify(wrong)).toBe('parts');
		// Bands, and what sways.
		const streaks = { ...burning, pictures: { ...PICTURES, sway: PICTURES.noise, circle: PICTURES.noise, dust: PICTURES.noise, dust_slopes: PICTURES.noise }, parts: [{ ...part, sway: { much: 1, size: 2 }, mass: [1, 2], swirl: 1, pull: { much: 1, within: 2 }, push: 0.1, cylinder: { radius: 1, height: 2 }, jet: { speed: [1, 2], angle: 3 }, stretch: { speed: 5, wide: [1, 2], high: [1, 2], curve: { from: 0, to: 1, values: [0, 1] } }, apart: true, flip: true }, { ...part, look: 'trail', follows: 0, every: 0.1, first: 0, skip: 0.01, joined: 'curve', along: 'length' }, { ...part, look: 'dust', disc: 1, colour_to: [1, 1, 1] }] };
		expect(problemOfLine(streaks)).toBeNull();
		expect(problemOfLine({ ...streaks, pictures: { ...streaks.pictures, sway: undefined } })).toBe('pictures');
		for (const wrong of [{ follows: 1 }, { follows: 5 }, { follows: undefined }, { every: undefined }, { every: 0 }, { first: undefined }, { skip: -1 }, { joined: undefined }, { along: 'number' }, { look: 'flame' }]) expect(problemOfLine({ ...streaks, parts: [streaks.parts[0], { ...streaks.parts[1], ...wrong }] }), JSON.stringify(wrong)).toBe('parts');
		for (const wrong of [{ mass: [0, 1] }, { sway: { much: 1, size: 0 } }, { jet: { speed: [1, 2], angle: 90 } }, { pull: { much: 1 } }, { stretch: { speed: 1 } }, { flip: 1 }, { disc: -1 }, { colour_to: 1 }, { skip: 0.1 }]) expect(problemOfLine({ ...streaks, parts: [{ ...streaks.parts[0], ...wrong }] }), JSON.stringify(wrong)).toBe('parts');
		const { index } = indexOf([burning as never], () => []);
		expect(index.effects).toEqual({ hearth: { when: 'on', kind: 'candle', parts: [part], pictures: PICTURES } });
	});
	const turning = { about: line.about, use: 'turn', model: FILE, axis: [0, 0, 1], at: [0, 1, 0], speed: -0.4, parts: [{ primitive: 1, triangles: [[0, 3], [5, 9]] }], size: [1, 1, 1] };
	it('of turning parts is known, and refused where nothing could turn', () => {
		expect(problemOfLine(turning)).toBeNull();
		expect([{ model: 'x' }, { axis: [0, 0, 0] }, { at: [0, 1] }, { speed: 0 }, { speed: '1' }, { parts: [] }, { parts: [{ primitive: 1, triangles: [[3, 3]] }] }, { parts: [{ primitive: -1, triangles: [[0, 1]] }] }].map((change) => problemOfLine({ ...turning, ...change }))).toEqual(['model', 'axis', 'at', 'speed', 'speed', 'parts', 'parts', 'parts']);
		const { size, about, use, model, ...kept } = turning;
		expect([size.length, about, use]).toEqual([3, line.about, 'turn']);
		expect(indexOf([turning as never], () => []).index.turns).toEqual({ [model]: kept });
	});
	it('of the view of a picture is known, and refused where nobody can look from', () => {
		const view = { about: line.about, use: 'view', turn: 312.5, lift: -27.5 };
		expect(problemOfLine(view)).toBeNull();
		expect([{ about: {} }, { turn: 360 }, { turn: -1 }, { turn: '1' }, { lift: LIFT.least - 1 }, { lift: 90 }, { lift: undefined }].map((change) => problemOfLine({ ...view, ...change }))).toEqual(['about', 'turn', 'turn', 'turn', 'lift', 'lift', 'lift']);
		expect(indexOf([view as never], () => []).index.views).toEqual({ [`${line.about.type}|${line.about.id}`]: { turn: 312.5, lift: -27.5 } });
	});
	it('may say that parts swing as well, and is refused where that is no swing', () => {
		const swing = { axis: [1, 0, 0], at: [0, 2, 0], arc: 0.2, often: 0.5, uneven: 0.03, inside: true, parts: [{ primitive: 0, triangles: [[0, 4]] }] };
		expect(problemOfLine({ ...turning, swing })).toBeNull();
		expect(indexOf([{ ...turning, swing } as never], () => []).index.turns[FILE]!.swing).toEqual(swing);
		expect([{ axis: [0, 0, 0] }, { at: 1 }, { arc: 2 }, { often: -1 }, { uneven: '1' }, { inside: undefined }, { parts: [] }].map((change) => problemOfLine({ ...turning, swing: { ...swing, ...change } }))).toEqual(Array(7).fill('swing'));
	});
	it('swings to both sides, and begins in the middle', () => {
		const swing = { arc: 0.2, often: 0.5 };
		expect(swungAt(0, swing)).toBeCloseTo(0);
		expect([Math.PI, 3 * Math.PI].map((t) => swungAt(t, swing))).toEqual([expect.closeTo(-0.2), expect.closeTo(0.2)]);
		expect(swungAt(0, { ...swing, uneven: 0.1 })).toBeCloseTo(0.1 * Math.sin(0.4 * Math.PI ** 2));
	});
	it('of turning parts cuts the triangles in two, and none gets lost', () => {
		const index = Array.from({ length: 30 }, (_, i) => i);
		const { moving, still } = parted(index, [[0, 3], [5, 9]]);
		expect(moving).toEqual([...index.slice(0, 9), ...index.slice(15, 27)]);
		expect([...moving, ...still].sort((a, b) => a - b)).toEqual(index);
	});
	it('puts the thing itself before its other forms', () => {
		const { index } = indexOf([{ ...line, variant: 3 }, { ...line, variant: 2 }, line] as AssetLine[], () => []);
		expect(index.models['item|2']!.map((m) => m.variant)).toEqual([undefined, 2, 3]);
	});
	it('leaves out what is not there for readers', () => {
		const { index, leftOut } = indexOf([line as AssetLine], () => null);
		expect([index, leftOut]).toEqual([NO_ASSETS, 1]);
	});
});

describe('points that move by themselves', () => {
	const sway = { along: [0, 0, -1] as [number, number, number], much: 0.1, often: 0.2, speed: 0.5 };
	it('go along the wind alone, never farther than they may, and stand where they take no part', () => {
		const at: [number, number, number] = [0.3, 1, -0.4];
		const far = Array.from({ length: 200 }, (_, i) => swayed(at, 0.5, sway, i / 20));
		expect(far.every(([x, y]) => x === at[0] && y === at[1])).toBe(true);
		const way = far.map(([, , z]) => z - at[2]);
		expect(Math.max(...way)).toBeCloseTo(0.05, 2);
		expect(Math.min(...way)).toBeCloseTo(-0.05, 2);
		expect(swayed(at, 0, sway, 3)).toEqual(at);
	});
	it('go in a wave: at the origin the numbers are those of the formula', () => {
		const wave = 2 * Math.PI * (-0.5 - 0.5 * Math.sin(2 * Math.PI * 0.05));
		expect(swayed([0, 0, 0], 1, sway, 1)[2]).toBeCloseTo(-0.1 * Math.sin(wave));
	});
	it('ripple along the thing, as far as the corner says', () => {
		const ripple = { about: [0, 0, 1] as [number, number, number], often: 0.5, speed: 1 };
		expect([0, 0.5, 1, 1.5].map((t) => rippled([0, 0, 0], 0.3, ripple, t))).toEqual([0, 0.3, 0, -0.3].map((n) => expect.closeTo(n)));
		expect(rippled([5, 5, 1], 0.3, ripple, 0)).toBeCloseTo(0.3);
		// From a place of its own, and another way.
		expect(rippled([3, 5, 9], 0.3, { ...ripple, from: [2, 0, 0], way: [1, 0, 0] }, 0)).toBeCloseTo(0.3);
	});
	it('shine evenly up to the most and back', () => {
		const seen = [0, 1, 2, 3].map((t) => shiningAt(t, { more: 0.4, often: 0.25 }));
		expect(seen).toEqual([1.2, 1.4, 1.2, 1].map((n) => expect.closeTo(n)));
	});
});

describe('the address of a file', () => {
	it('is its content, and is read back', () => {
		const path = assetPath({ file: FILE, media: 'model/gltf-binary' });
		expect(path).toBe(`/assets/ab/${FILE}.glb`);
		expect(readPlace('ab', `${FILE}.glb`)).toEqual({ file: FILE, media: 'model/gltf-binary' });
	});
	it.each([['cd', `${FILE}.glb`], ['ab', `${FILE}.html`], ['ab', 'assets.jsonl'], ['a', `${FILE}.glb`], ['ab', `${FILE}.GLB`]])('is nothing else: %s/%s', (folder, name) => expect(readPlace(folder, name)).toBeNull());
});

describe('what an effect is made of', () => {
	const part: Emitter = { look: 'glow', spawn: [{ at: 0, count: 4 }], life: [1, 2], start: [0, 1, 0], wide: [0.2, 0.4], colour: [1, 0.5, 0], alpha: 1 };
	const times = (spawn: Emitter['spawn'][number], seconds: number, back = Infinity) => [...birthsOf(spawn, seconds, back)].map(([at]) => Number(at.toFixed(3)));
	it('begins when it is said to', () => {
		expect(times({ at: 1, count: 2 }, 0.9)).toEqual([]);
		expect(times({ at: 1, count: 2 }, 1)).toEqual([1, 1]);
		expect(times({ every: 2, count: 1 }, 5)).toEqual([0, 2, 4]);
		expect(times({ every: 2, count: 1 }, 5, 1.5)).toEqual([4]);
		expect(times({ rate: 2 }, 1.2)).toEqual([0.5, 1]);
		expect(times({ rate: 2, after: 1, lasts: 1 }, 9)).toEqual([1.5, 2]);
		expect(times({ rate: 2, lasts: 1, pause: 3 }, 5, 4.5)).toEqual([1, 4.5, 5]);
		// Long after the beginning there are as many as ever, and no more work.
		expect(times({ rate: 10 }, 1e6, 1)).toHaveLength(10);
	});
	it('follows its curves, which hold at both ends', () => {
		const curve = { from: 0.2, to: 0.6, values: [0, 1, 3] };
		expect([0, 0.3, 0.4, 0.5, 1].map((at) => curveAt(curve, at))).toEqual([0, expect.closeTo(0.5), expect.closeTo(1), expect.closeTo(2), 3]);
		expect(curveAt({ from: 0, to: 1, values: [7] }, 0.5)).toBe(7);
	});
	it('is the same at the same moment, and every one of it lives its own time', () => {
		expect(particlesOf(part, 0.5, 3)).toEqual(particlesOf(part, 0.5, 3));
		expect(particlesOf(part, 0.5, 3)).not.toEqual(particlesOf(part, 0.5, 4));
		expect([0.5, 2].map((at) => particlesOf(part, at, 3).length)).toEqual([4, 0]);
		const sizes = particlesOf(part, 0.5, 3).map((p) => p.wide);
		expect(new Set(sizes).size).toBe(4);
		expect(sizes.every((n) => n >= 0.2 && n <= 0.4)).toBe(true);
		expect(particlesOf({ ...part, life: null, spawn: [{ at: 0, count: 1 }] }, 99, 0)).toHaveLength(1);
	});
	it('goes its way: up, faster with its rise, and less far where it is held back', () => {
		const at = (change: Partial<Emitter>, seconds = 0.5) => particlesOf({ ...part, ...change }, seconds, 0)[0]!;
		expect(at({ up: [2, 2] }).at).toEqual([0, expect.closeTo(2), 0]);
		expect(at({ rise: 2 }).at[1]).toBeCloseTo(1.25);
		expect(at({ rise: 2 }).speed[1]).toBeCloseTo(1);
		expect(at({ up: [2, 2], drag: 3 }).at[1]).toBeCloseTo(1 + (2 * (1 - Math.exp(-1.5))) / 3);
		expect(at({ turned: [90, 90], turn: 180 }).turned).toBeCloseTo(Math.PI);
		const [away, cone] = [at({ outward: { speed: [1, 1], from: [0, 0, 0] } }), at({ cone: { speed: 2, angle: 0 } })];
		expect([away.at[1], cone.at[1]]).toEqual([expect.closeTo(1.5), expect.closeTo(2)]);
		for (const { at: [x, y, z] } of particlesOf({ ...part, ball: 0.3, spawn: [{ at: 0, count: 50 }] }, 0, 0)) expect(Math.hypot(x, y - 1, z)).toBeLessThanOrEqual(0.3);
	});
	const going = { begin: [1, 0, 0] as [number, number, number], speed: [0, 2, 0] as [number, number, number], age: 0.505, mass: 2, drift: 0, field: null };
	const near = (at: number[]) => at.map((n) => expect.closeTo(n, 1));
	/** A field that goes the same way everywhere. */
	const even: Field = { wide: 2, ways: Float32Array.from({ length: 24 }, (_, i) => (i % 3 === 0 ? 1 : 0)) };
	it('is followed in small steps where forces act, which comes to the same as the formula where there is one', () => {
		const rising = wentTo({ ...part, rise: 2 }, going);
		const stepped = wentTo({ ...part, rise: 2 }, going, { every: 0.1 });
		expect(stepped.at).toEqual(near(rising.at));
		expect(stepped.speed).toEqual(near(rising.speed));
		expect(stepped.trace).toHaveLength(6);
		expect(stepped.trace[0]).toEqual([1, 0, 0]);
		// 0.1 faster with each of 60 pictures a second is 6 more in a second.
		expect(wentTo({ ...part, push: 0.1 }, { ...going, speed: [0, 0, 0] }).speed[1]).toBeCloseTo(3.03);
		// The heavier, the less.
		const sway = { ...part, sway: { much: 4, size: 1 } };
		expect([2, 4].map((mass) => wentTo(sway, { ...going, mass, field: even }).speed[0])).toEqual([expect.closeTo(1.01), expect.closeTo(0.505)]);
		// Around the upright axis, and back to the middle, from near only.
		expect(wentTo({ ...part, swirl: 2 }, { ...going, speed: [0, 0, 0] }).speed[2]).toBeGreaterThan(0.4);
		expect([2, 0.5].map((within) => Math.sign(wentTo({ ...part, pull: { much: 5, within } }, { ...going, speed: [0, 0, 0] }).speed[0]))).toEqual([-1, 0]);
	});
	it('sways between the places of its field, which repeats', () => {
		const field: Field = { wide: 2, ways: new Float32Array(24) };
		field.ways[3] = 1;
		expect([0, 0.25, 0.5, 0.75, 1.5, -0.5].map((x) => wayAt(field, [x, 0, 0])[0])).toEqual([0, 0.5, 1, 0.5, 1, 1].map((n) => expect.closeTo(n)));
		expect(wayAt(even, [0.3, 0.9, 7.7])).toEqual([expect.closeTo(1), 0, 0]);
	});
	it('begins in a cylinder and in a jet, and is longer the faster it is', () => {
		const many = { ...part, spawn: [{ at: 0, count: 60 }], start: [0, 0, 0] as [number, number, number], cylinder: { radius: 0.5, height: 4 } };
		const places = particlesOf(many, 0, 0).map((p) => p.at);
		expect(Math.max(...places.map(([x, , z]) => Math.hypot(x, z)))).toBeLessThanOrEqual(0.5);
		expect(Math.max(...places.map(([, y]) => Math.abs(y)))).toBeGreaterThan(1);
		for (const { speed } of particlesOf({ ...many, jet: { speed: [10, 20], angle: 5 } }, 0, 0)) {
			expect(Math.hypot(speed[0], speed[2])).toBeLessThanOrEqual(speed[1] * Math.tan((5 * Math.PI) / 180) + 1e-9);
			expect(speed[1]).toBeLessThanOrEqual(20);
		}
		const long = (speed: number) => particlesOf({ ...part, wide: [1, 1], up: [speed, speed], stretch: { speed: 10, wide: [1, 0.5], high: [1, 3], curve: { from: 0, to: 1, values: [0, 1] } } }, 0.5, 0)[0]!;
		expect([0, 5, 30].map((speed) => [long(speed).wide, long(speed).high])).toEqual([[1, 1], [0.75, 2], [0.5, 3]]);
		const [same, apart] = [false, true].map((apart) => particlesOf({ ...part, wide: [0, 1], high: [0, 1], apart }, 0.5, 0));
		expect([same!.every((p) => p.wide === p.high), apart!.every((p) => p.wide === p.high)]).toEqual([true, false]);
		expect(new Set(particlesOf({ ...many, flip: true }, 0.5, 0).map((p) => Math.sign(p.high)))).toEqual(new Set([1, -1]));
	});
	const band: Emitter = { look: 'trail', spawn: [], life: [0.5, 0.5], start: [0, 0, 0], wide: [0.1, 0.2], colour: [1, 1, 1], follows: 0, every: 0.1, first: 0.1, skip: 0.01, joined: 'curve', along: 'length' };
	it('has one band behind it, whose first points go first', () => {
		const flying = { ...part, life: [2, 2] as [number, number], up: [3, 3] as [number, number], spawn: [{ at: 0, count: 1 }] };
		const went = particlesOf(flying, 1.05, 0, null, band);
		// The first point is not at the birth.
		expect(went[0]!.trace![0]).toEqual([expect.closeTo(part.start[0]!, 1), expect.closeTo(part.start[1]! + 0.3, 1), expect.anything()]);
		const pieces = bandsOf(band, went);
		// A straight way needs one piece between two points. Points stay (1 - f) * 0.5 seconds, so those from 0.8 on are there.
		expect(pieces).toHaveLength(2);
		expect([pieces[0]!.chance, pieces[0]!.age, pieces[1]!.chance, pieces[1]!.age]).toEqual([0, 0.5, 0.5, 1].map((n) => expect.closeTo(n)));
		expect(pieces[0]!.cuts![1]).toEqual(pieces[1]!.cuts![0]);
		expect(bandsOf(band, particlesOf(flying, 2.5, 0, null, band))).toEqual([]);
	});
	it('has a band that bends, with its picture along the length of it', () => {
		const trace: Point[] = [[0, 0, 0], [1, 0, 0], [1.005, 0, 0], [1, 3, 0], [1, 3.001, 0]];
		const one = { ...particlesOf({ ...part, spawn: [{ at: 0, count: 1 }], life: null }, 0, 0)[0]!, trace, age: 0.25, life: 4 };
		const pieces = bandsOf({ ...band, life: [9, 9] }, [one]);
		// The third is too near to the second. The last one stays, however near it is.
		expect(Math.max(...pieces.map((p) => p.age))).toBeCloseTo(1);
		const corner = pieces.findIndex((p) => Math.abs(p.age - 1 / 4.001) < 1e-6);
		expect(corner).toBeGreaterThan(2);
		const ends = pieces.map(({ at, speed }) => [0.5, -0.5].map((k) => at.map((n, i) => n - speed[i]! * k)));
		expect(ends[corner]![1]).toEqual([1, 0, 0].map((n) => expect.closeTo(n)));
		// It goes on in the middle of both ways there, and no piece leaves a gap.
		const { way } = pieces[corner]!.cuts![1];
		expect(way).toEqual([Math.SQRT1_2, Math.SQRT1_2, 0].map((n) => expect.closeTo(n)));
		for (const [i, [begin]] of ends.slice(1).entries()) {
			expect(begin).toEqual(ends[i]![1]!.map((n) => expect.closeTo(n)));
			expect(pieces[i + 1]!.cuts![0]).toEqual(pieces[i]!.cuts![1]);
		}
		expect(pieces.length).toBeLessThanOrEqual(3 * 16);
	});
	it('begins on a level disc, in a colour between two', () => {
		const all = particlesOf({ ...part, start: [0, 1, 0], disc: 2, colour: [0, 1, 0], colour_to: [1, 3, 0], spawn: [{ at: 0, count: 80 }] }, 0, 0);
		const away = all.map(({ at: [x, , z] }) => Math.hypot(x, z));
		expect(Math.max(...away)).toBeLessThanOrEqual(2);
		// Most of them are at the edge: an eighth of them only within a quarter of the disc's own area.
		expect(away.filter((n) => n > 1).length).toBeGreaterThan(60);
		expect(new Set(all.map(({ at }) => at[1]))).toEqual(new Set([1]));
		for (const { colour } of all) expect(colour[1]).toBeCloseTo(1 + 2 * colour[0]!);
		expect(new Set(all.map(({ colour }) => colour[0])).size).toBeGreaterThan(20);
	});
	it('says how far its smoke goes apart from the rest', () => {
		const fire = { parts: [{ ...part, look: 'flame' as const, life: null, spawn: [{ at: 0, count: 1 }], wide: [1, 1] as [number, number] }, { ...part, look: 'smoke' as const, spawn: [{ rate: 5 }], up: [5, 5] as [number, number], wide: [1, 1] as [number, number] }] };
		expect(reachOf(fire, true)![1][1]).toBeGreaterThan(reachOf(fire)![1][1] + 1);
		expect(reachOf({ parts: [fire.parts[0]!] }, true)).toBeNull();
	});
	it('ends, or goes on', () => {
		expect(lengthOf({ parts: [part, { ...part, spawn: [{ rate: 9, after: 1, lasts: 2 }] }] })).toBe(5);
		for (const spawn of [{ rate: 9 }, { every: 1, count: 1 }, { rate: 9, lasts: 1, pause: 1 }]) expect(lengthOf({ parts: [{ ...part, spawn: [spawn] }] })).toBe(Infinity);
	});
	it('takes the room of its flames, not of its sparks', () => {
		expect(reachOf({ parts: [{ ...part, look: 'flare' }] })).toBeNull();
		expect(reachOf({ parts: [{ ...part, look: 'flame', life: null, spawn: [{ at: 0, count: 1 }], wide: [0.4, 0.4], high: [1, 1] }] })).toEqual([[-0.2, 0.5, -0.2], [0.2, 1.5, 0.2]]);
	});
	it('is seen near to the thing itself only where it would be lost in all of it', async () => {
		const before = await sampleAssets.index();
		const [model] = before.models['item|2']!;
		const near = async (most: number) => {
			const models = { ...before.models, 'item|2': [{ ...model!, box: [[0, 0, 0], [1, most, 1]], own_box: [[0, 0, 0], [1, 1, 1]] }] };
			return (await sampleReader.read((source) => readShown(source, { ...sampleAssets, index: async () => ({ ...before, models }) as never }, '2', 'en')))!.models[0]!.near;
		};
		expect([await near(3), await near(2)]).toEqual([[[0, 0, 0], [1, 1, 1]], undefined]);
	});
	it('comes with the thing it is at, and takes the place of the single flame', async () => {
		const file = { file: FILE, media: 'image/webp', bytes: 9 };
		const before = await sampleAssets.index();
		const [model] = before.models['item|2']!;
		const give = (effects: object, flames: object = {}) => sampleReader.read((source) => readShown(source, { ...sampleAssets, index: async () => ({ ...before, effects, flames, lamps: { ...before.lamps, [model!.file]: { switch: true, fade: null, glow: [], lights: [], flames: [{ kind: 'candle', at: [0, 1, 0] }] } } }) as never }, '2', 'en'));
		const flat = { shape: file, noise: file, bands: [], top: [1, 1, 1], bottom: [1, 1, 1], noise_scale: 1, size: [1, 1], erode: 1, speed: 1 };
		const shown = (await give({ hearth: { when: 'on', kind: 'candle', parts: [part], pictures: { glow: file } }, dust: { when: 'always', things: { 2: [1, 0, 0] }, parts: [part], pictures: { glow: file } }, other: { when: 'always', things: { 3: [1, 0, 0] }, parts: [part], pictures: { glow: file } } }, { candle: flat }))!;
		expect(shown.models[0]!.effects).toEqual([{ effect: 'hearth', when: 'on', at: [[0, 1, 0]] }, { effect: 'dust', when: 'always', at: [[1, 0, 0]] }]);
		expect(Object.keys(shown.effects!)).toEqual(['hearth', 'dust']);
		expect(shown.effects!.hearth!.pictures.glow).toBe(assetPath(file as never));
		expect(shown.flames?.candle).toBeUndefined();
		const old = (await give({}, { candle: flat }))!;
		expect([old.flames?.candle === undefined, 'effects' in old, 'effects' in old.models[0]!]).toEqual([false, false, false]);
	});
});

describe('giving out a file', () => {
	const ask = async (headers: Record<string, string> = {}, change = (name: string) => name) => {
		const { path } = (await sampleReader.read((source) => readShown(source, sampleAssets, '2', 'en')))!.models[0]!;
		const [, , folder, name] = path.split('/');
		return giveFile(sampleAssets, { folder: folder!, name: change(name!) }, new Request(`http://localhost${path}`, { headers }));
	};
	it('keeps it for ever, for this site only', async () => {
		const answer = await ask();
		expect([answer.status, answer.headers.get('content-type')]).toEqual([200, 'model/gltf-binary']);
		expect(answer.headers.get('cache-control')).toContain('immutable');
		expect(answer.headers.get('cross-origin-resource-policy')).toBe('same-origin');
		expect(answer.headers.get('content-disposition')).toBeNull();
		expect(new TextDecoder().decode((await answer.arrayBuffer()).slice(0, 4))).toBe('glTF');
	});
	it('gives a part, as a player of sound asks for it', async () => {
		const whole = await (await ask()).arrayBuffer();
		const answer = await ask({ range: 'bytes=4-7' });
		expect([answer.status, answer.headers.get('content-range')]).toEqual([206, `bytes 4-7/${whole.byteLength}`]);
		expect(await answer.arrayBuffer()).toEqual(whole.slice(4, 8));
		expect((await ask({ range: `bytes=${whole.byteLength}-` })).status).toBe(416);
	});
	it('gives nothing to another site, to a window of its own, or for another name', async () => {
		for (const answer of [await ask({ 'sec-fetch-site': 'cross-site' }), await ask({ 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'document' }), await ask({}, (name) => name.replace(/.\./, 'x.'))]) {
			expect([answer.status, answer.headers.get('cache-control')]).toEqual([404, 'no-store']);
			expect(await answer.text()).toBe('');
		}
	});
	it.each([['bytes=0-', { from: 0, to: 9 }], ['bytes=-3', { from: 7, to: 9 }], ['bytes=2-99', { from: 2, to: 9 }], ['bytes=5-2', 'none'], ['bytes=0-1,3-4', null], [null, null], ['bytes=-', null]])('reads the range %s', (header, expected) => expect(readRange(header, 10)).toEqual(expected));
});

describe('the dyes for a place', () => {
	const tag = (role: 'all' | 'any' | 'no', label: number) => ({ role, state: 'resolved', label }) as const;
	const setting = (value: object): Dye => ({ settings: 1, dyeing: { state: 'confirmed_source', value: { accepts: [], accent: [], parts: [], dye: null, ...value }, reasons: [] }, first: null }) as Dye;
	const dyes = [{ id: '10', file: FILE, labels: [1] }, { id: '11', file: FILE, labels: [1, 2] }, { id: '12', file: FILE, labels: [3] }];
	it('meet all, any and none of the tags', () => {
		const fit = (...tags: ReturnType<typeof tag>[]) => dyesFor('item', [setting({ accepts: [{ things: [], tags }] })], dyes);
		expect(fit(tag('all', 1), tag('all', 2))).toEqual(['11']);
		expect(fit(tag('any', 2), tag('any', 3))).toEqual(['11', '12']);
		expect(fit(tag('all', 1), tag('no', 2))).toEqual(['10']);
		expect(fit()).toEqual([]);
	});
	it('are those of that place only, and those named', () => {
		const settings = [setting({ accent: [{ things: [{ state: 'resolved', ref: { type: 'item', id: '12' } }], tags: [] }], parts: [{ part: 3, accepts: [{ things: [], tags: [tag('all', 2)] }], first: null }] })];
		expect([dyesFor('item', settings, dyes), dyesFor('accent', settings, dyes), dyesFor('part-3', settings, dyes), dyesFor('part-4', settings, dyes)]).toEqual([[], ['12'], ['11'], []]);
	});
	it('are none if a setting says nothing', () => {
		expect(dyesFor('item', [{ settings: 1, dyeing: { state: 'not_observed', value: null, reasons: [] }, first: null }], dyes)).toEqual([]);
	});
});

describe('what the viewer gets', () => {
	it('is the model of the sample with its dyes and their names', async () => {
		const shown = (await sampleReader.read((source) => readShown(source, sampleAssets, '2', 'ja')))!;
		expect(shown.models).toHaveLength(1);
		expect(shown.models[0]!.places.map((p) => [p.place, p.dyes])).toEqual([['item', ['1']], ['accent', ['1']]]);
		expect(shown.dyes['1']!.name).not.toMatch(/^#/);
	});
	it('of a dye is the first thing of a list that takes it, coloured with it, and with nothing to choose', async () => {
		await sampleReader.read(async (source) => {
			const shown = (await readShown(source, sampleAssets, '1', 'en', ['404', '2']))!;
			const [thing, dye] = [(await readShown(source, sampleAssets, '2', 'en'))!, await nameOfThing(source, '1', 'en')];
			expect([shown.id, shown.name, shown.dyed, Object.keys(shown.dyes)]).toEqual(['2', `${thing.name} (${dye})`, { item: '1' }, ['1']]);
			expect(shown.models.map((m) => m.places.map((p) => [p.place, p.dyes]))).toEqual([[['item', []], ['accent', []]]]);
			// So the viewer colours it from the start.
			const [file] = filesOf({ things: [{ id: '2', model: 0, dyes: shown.dyed! }], ...START }, () => shown, null);
			expect(file!.colours.get(0)).toEqual({ path: shown.dyes['1']!.path, pattern: false });
			expect(await readDyeSample(source, sampleAssets, '1', ['404'])).toBeNull();
			expect(await readDyeSample(source, sampleAssets, '2', ['2'])).toBeNull();
			// Two strips, and nothing says which one is meant.
			const index = await sampleAssets.index();
			const twice = { ...sampleAssets, index: async () => ({ ...index, dyes: [...index.dyes, ...index.dyes] }) } as AssetSource;
			expect(await readDyeSample(source, twice, '1', ['2'])).toBeNull();
		});
	});
	it('is nothing without a model, or without files', async () => {
		expect(await sampleReader.read((source) => readShown(source, sampleAssets, '1', 'ja'))).toBeNull();
		expect(await sampleReader.read((source) => readShown(source, noAssets, '2', 'ja'))).toBeNull();
	});
});

describe('the view as one value', () => {
	const look: Look = { things: [{ id: '2', model: 0, dyes: { item: '1', 'part-3': '7' } }, { id: '9', model: 1, dyes: {} }], ...START };
	it('goes into an address and back', () => {
		expect(writeLook(look)).toBe('2.0:item.1:part-3.7_9.1~30,18,1');
		expect(readLook(writeLook(look))).toEqual(look);
		const person: Look = { ...look, person: { pose: 'stand', skin: 'skin-7' } };
		expect(readLook(writeLook({ ...person, things: [] }))).toEqual({ ...person, things: [] });
		expect(writeLook(person)).toBe(`${writeLook(look)}~stand.skin-7`);
		expect([readLook(writeLook(person)), readLook(`${writeLook(look)}~stand`)?.person]).toEqual([person, { pose: 'stand', skin: null }]);
	});
	it.each(['', '2.0', '2.0~a,b,c', '2.0:hat.1~1,2,3', 'x.0~1,2,3', '2.0~1.2.3,4,5'])('refuses %j', (text) => expect(readLook(text)).toBeNull());
	it('stays within its limits', () => {
		expect(turned(look, { turn: -40, lift: 500, near: 100 })).toMatchObject({ turn: 350, lift: LIFT.most, near: NEAR.most });
	});
});

describe('something that is worn', () => {
	const REST = 'cd'.repeat(32);
	const HAT_HAIR = 'ef'.repeat(32);
	const worn = (type: string, id: string, covers: string[], more: object = {}) => ({ ...line, about: { type, id }, file: id.padStart(64, '0'), bytes: 100, dye: [], skeleton: REST, covers, ...more });
	const pose = (id: string, file = FILE) => ({ about: { type: 'avatar', id }, use: 'pose', file, media: 'model/gltf-binary', bytes: 10 });
	const lines = [
		pose('rest', REST),
		pose('walk', 'ba'.repeat(32)),
		pose('stand'),
		{ about: { type: 'avatar', id: 'skin-1' }, use: 'skin', rgb: [0.5, 0.4, 0.3] },
		worn('item', '2', ['torso', 'legs'], { skin: 1 }),
		worn('item', '71', ['torso'], { default: true }),
		worn('item', '72', ['feet'], { default: true }),
		worn('avatar', '73', ['head'], { slot: 'head' }),
		worn('avatar', '74', ['legs'])
	];
	const source = (all: object[]): AssetSource => ({ sample: true, index: async () => indexOf(all as never, () => []).index, file: async () => null });
	const shownOf = (all: object[]) => sampleReader.read((s) => readShown(s, source(all), '2', 'en'));
	const seen = async (all: object[], look: Partial<Look> = {}) => {
		const shown = (await shownOf(all))!;
		return filesOf({ things: [{ id: '2', model: 0, dyes: {} }], ...START, person: { pose: 'stand', skin: null }, ...look }, () => shown, shown.person).map((f) => f.file.path.replace(/^.*\/0*|\.glb$/g, ''));
	};
	it('is shown on a figure, standing first', async () => {
		const { person } = (await shownOf(lines))!;
		expect(person!.poses.map((p) => p.id)).toEqual(['stand', 'walk']);
		expect(person!.rest).toContain(REST);
		expect(person!.skins).toEqual([{ id: 'skin-1', rgb: [0.5, 0.4, 0.3] }]);
	});
	it('comes with something for the parts that it leaves, and never twice for one', async () => {
		expect(await seen(lines)).toEqual(['2', '73', '72']);
		expect(await seen(lines.map((l) => (l.about.id === '2' ? { ...l, covers: ['hat'] } : l)))).toEqual(['2', '73', '71', '74', '72']);
	});
	it('says how much all of it is', async () => {
		expect(await readModelFacts(source(lines), '2')).toMatchObject({ bytes: 320 });
		expect(await readModelFacts(source(lines.slice(3)), '2')).toMatchObject({ bytes: 100 });
	});
	it('stands alone if it is made for another skeleton', async () => {
		const other = lines.map((l) => (l.about.id === '2' ? { ...l, skeleton: FILE } : l));
		expect((await shownOf(other))!.person).toBeNull();
		expect(await seen(other)).toEqual(['2']);
	});
	it('is seen from below at first if it is on a ceiling', async () => {
		const with_ = (on: object) => shownOf(lines.map((l) => (l.about.id === '2' ? { ...l, skeleton: null, ...on } : l)));
		expect((await with_({ on: 'ceiling' }))!.below).toBe(true);
		expect((await with_({ on: 'wall' }))!.below).toBeUndefined();
		expect((await with_({}))!.below).toBeUndefined();
		expect(START_BELOW.lift).toBeLessThan(0);
		// Free to turn: from there up to the usual height and over it.
		expect(turned({ things: [], ...START_BELOW }, { lift: 60 }).lift).toBe(START_BELOW.lift + 60);
	});
	it('is seen at first as in its picture, in each of its forms', async () => {
		const view = { about: { type: 'item', id: '2' }, use: 'view', turn: 190, lift: -12 };
		expect((await shownOf([...lines, view as never]))!.view).toEqual({ turn: 190, lift: -12 });
		expect((await shownOf(lines))!.view).toBeUndefined();
		// Nothing that is there is out of reach for who turns it back.
		expect(turned({ things: [], turn: 0, lift: LIFT.least, near: 1 }, {}).lift).toBe(LIFT.least);
	});
	it('is seen at first from the side that takes the dye', () => {
		/** Upright squares, each seen from the front or from behind. `at`: how far to the front it stands. */
		const wall = (...sides: { size: number; back?: boolean; dyed?: boolean; at?: number }[]) =>
			sides.flatMap(({ size, back = false, dyed = false, at = 0 }) => {
				const [a, b, c, d] = [[0, 0, at], [size, 0, at], [size, size, at], [0, size, at]] as [Face[0], Face[0], Face[0], Face[0]];
				return ([[a, b, c], [a, c, d]] as Face[]).map((face) => ({ face: back ? ([face[0], face[2], face[1]] as const) : face, dyed }));
			});
		expect(dyedSide(wall({ size: 2 }, { size: 2, back: true, dyed: true }), START)).toBe(180);
		expect(dyedSide(wall({ size: 2, dyed: true }, { size: 2, back: true }), START)).toBe(0);
		expect(dyedSide(wall({ size: 2, dyed: true }, { size: 2, back: true, dyed: true }), START)).toBe(0);
		expect(dyedSide(wall({ size: 2 }, { size: 2, back: true }), START)).toBe(0);
		expect(dyedSide([], START)).toBe(0);
		// What is hidden does not count: here the dye lies under the front.
		const covered = wall({ size: 2, at: 0.1 }, { size: 2, dyed: true }, { size: 2, back: true, dyed: true });
		expect(dyedShare(covered, { turn: 0, lift: 0 })).toBe(0);
		expect(dyedSide(covered, START)).toBe(180);
		// A frame keeps its picture in front, though all of its back takes the dye.
		const frame = wall({ size: 2, dyed: true }, { size: 1.5, at: 0.01 }, { size: 2, back: true, dyed: true });
		expect(dyedShare(frame, { turn: 0, lift: 0 })).toBeCloseTo(1 - (1.5 / 2) ** 2, 1);
		expect(dyedSide(frame, START)).toBe(0);
	});
	it('has other hair under a hat', async () => {
		const shown = (await shownOf(lines.map((l) => (l.about.id === '2' ? { ...l, covers: ['hair'], with_hat: { file: HAT_HAIR, bytes: 5, triangles: 3, dye: [], skin: null } } : l))))!;
		const hat = { ...shown, id: '5', models: [{ ...shown.models[0]!, path: 'hat', covers: ['hat'], withHat: null }] };
		const look = (...ids: string[]) => filesOf({ things: ids.map((id) => ({ id, model: 0, dyes: {} })), ...START, person: { pose: 'stand', skin: null } }, (id) => (id === '5' ? hat : shown), shown.person)[0]!.file.path;
		expect([look('2'), look('2', '5')]).toEqual([shown.models[0]!.path, `/assets/ef/${HAT_HAIR}.glb`]);
	});
	it('gives way to what was put on before it for the same part, and only to what is worn', () => {
		expect(wear([['torso'], ['torso', 'legs'], ['legs'], null, ['hat'], ['hat']])).toEqual([0, 0, 2, null, 4, 4]);
		expect(wear([['torso', 'legs'], ['torso'], ['legs']])).toEqual([0, 0, 0]);
	});
	it('is in the wardrobe with all else that is made for the figure, with all dyes', async () => {
		const wardrobe = (await readWardrobe(source([...lines, { ...line, about: { type: 'item', id: '80' } }])))!;
		expect(Object.keys(wardrobe.models)).toEqual(['2', '71', '72']);
		expect(wardrobe.person.fills.length).toBe(4);
		expect(await readWardrobe(noAssets)).toBeNull();
	});
	it('says which stage and rarity each form of it is', async () => {
		const plant = lines.find((l) => l.about.id === '2')!;
		const shown = await shownOf([...lines.filter((l) => l !== plant), { ...plant, variant: 2, stage: 'sprout' } as AssetLine, { ...plant, stage: 'grown', rarity: 'common' } as AssetLine]);
		expect(shown!.models.map((m) => m.form)).toEqual([{ stage: 'grown', rarity: 'common' }, { stage: 'sprout', rarity: null }]);
	});
	it('takes the pattern and the strip of one dye, the strip for each material that is dyed', async () => {
		const dye = { path: 'strip', pattern: 'pattern', name: '', accent: false };
		const model = { ...(await shownOf(lines))!.models[0]!, places: [0, 2].map((material) => ({ place: 'item' as const, material, dyes: ['7'] })), pattern: [1] };
		const colours = (dyes: Look['things'][number]['dyes']) => [...filesOf({ things: [{ id: '2', model: 0, dyes }], ...START }, () => ({ models: [model], dyes: { '7': dye } }), null)[0]!.colours];
		expect(colours({ item: '7' })).toEqual([[0, { path: 'strip', pattern: false }], [2, { path: 'strip', pattern: false }], [1, { path: 'pattern', pattern: true }]]);
		expect(colours({})).toEqual([[0, null], [2, null], [1, null]]);
	});
	it('glows by its own colours or by those of its dye, never by both', async () => {
		const [own, other] = [{ slots: [14], times: 4 }, { slots: [8, 14], times: 4 }];
		const more = [
			{ about: { type: 'item', id: '7' }, use: 'dye', file: FILE, media: 'image/png', bytes: 9, width: 16, height: 1, pattern: { file: HAT_HAIR, bytes: 5 }, glow: other },
			{ about: { type: 'item', id: '8' }, use: 'dye', file: FILE, media: 'image/png', bytes: 9, width: 16, height: 1 }
		];
		expect(more.map(problemOfLine)).toEqual([null, null]);
		const wardrobe = (await readWardrobe(source([...lines.map((l) => (l.about.id === '2' ? { ...l, dye: [{ place: 'item', material: 0 }], pattern: [1], glow: own } : l)), ...more])))!;
		const shining = (dyes: Look['things'][number]['dyes']) => [...filesOf({ things: [{ id: '2', model: 0, dyes }], ...START }, () => ({ models: [wardrobe.models['2']!], dyes: wardrobe.dyes }), null)[0]!.shining];
		expect(shining({})).toEqual([[0, { glow: own, isPattern: false }]]);
		expect(shining({ item: '7' })).toEqual([[0, { glow: other, isPattern: false }], [1, { glow: other, isPattern: true }]]);
		expect(shining({ item: '8' })).toEqual([]);
	});
});

describe('the folder of the makers', () => {
	const made = model([{ least: [0, 0, 0], most: [1, 1, 1], material: 0, colour: 0 }], [strip([[1, 2, 3]])], 1);
	const lineOf = (bytes: Uint8Array, id = '2') => ({ ...line, about: { type: 'item', id }, file: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, triangles: made.triangles, box: made.box, dye: [] });
	async function read(lines: object[], files: Map<string, Uint8Array>) {
		const root = await mkdtemp(join(tmpdir(), 'space-assets-'));
		try {
			await writeFile(join(root, 'assets.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n'));
			for (const [name, bytes] of files) {
				await mkdir(join(root, 'files', name.slice(0, 2)), { recursive: true });
				await writeFile(join(root, 'files', name.slice(0, 2), `${name}.glb`), bytes);
			}
			return await readAssets([root], sample);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	}
	it('is taken with each file once, without what readers cannot see', async () => {
		const one = lineOf(made.bytes);
		const found = await read([one, { ...one, about: { type: 'item', id: '1' } }, lineOf(made.bytes, '987654')], new Map([[one.file, made.bytes]]));
		expect([found.problems, found.files.length, found.leftOut, Object.keys(found.index.models)]).toEqual([[], 1, 1, ['item|2', 'item|1']]);
		expect(found.words[0]).toContain('"meshes"');
	});
	it('is refused if a file is missing, another one, or of another kind', async () => {
		const one = lineOf(made.bytes);
		const other = made.bytes.slice();
		other[other.length - 1]! ^= 1;
		const text = new TextEncoder().encode('<script>');
		const problem = async (l: typeof one, files: [string, Uint8Array][]) => (await read([l], new Map(files))).problems.map((p) => p.split(': ')[1]);
		expect(await problem(one, [])).toEqual(['missing']);
		expect(await problem(one, [[one.file, other]])).toEqual(['content']);
		expect(await problem({ ...one, bytes: 5 }, [[one.file, made.bytes]])).toEqual(['size']);
		expect(await problem(lineOf(text), [[lineOf(text).file, text]])).toEqual(['kind']);
		expect((await read([{ ...one, use: 'x' }], new Map())).problems).toEqual(['line 1: use']);
	});
	it('is refused if the turning parts are those of models of another release', async () => {
		const one = lineOf(made.bytes);
		const turn = (model: string) => ({ about: one.about, use: 'turn', model, axis: [0, 1, 0], at: [0, 0, 0], speed: 1, parts: [{ primitive: 0, triangles: [[0, 1]] }] });
		expect((await read([one, turn(one.file)], new Map([[one.file, made.bytes]]))).problems).toEqual([]);
		expect((await read([one, turn(FILE)], new Map([[one.file, made.bytes]]))).problems).toEqual([`turning parts for models of another release: 1 of 1, the first ${FILE}`]);
	});
	it('is refused if a view is that of a thing without a model', async () => {
		const one = lineOf(made.bytes);
		const view = (id: string) => ({ about: { type: 'item', id }, use: 'view', turn: 20, lift: 5 });
		expect((await read([one, view(one.about.id)], new Map([[one.file, made.bytes]]))).problems).toEqual([]);
		expect((await read([one, view(one.about.id), view('1')], new Map([[one.file, made.bytes]]))).problems).toEqual(['views of things without a model: 1 of 2, the first item|1']);
	});
	it('is refused if the light was made for models of another release', async () => {
		const one = lineOf(made.bytes);
		const light = (model: string) => ({ about: one.about, use: 'light', model, switch: false, fade: null, glow: [{ material: 0, slot: 0, on: 5, off: 5 }] });
		expect((await read([one, light(one.file)], new Map([[one.file, made.bytes]]))).problems).toEqual([]);
		expect((await read([one, light(one.file), light(FILE)], new Map([[one.file, made.bytes]]))).problems).toEqual([`light for models of another release: 1 of 2, the first ${FILE}`]);
	});
	it('is refused if the light or the turning parts of a thing are for the model of another thing', async () => {
		const [one, other] = [lineOf(made.bytes), lineOf(model([{ least: [0, 0, 0], most: [1, 2, 1], material: 0, colour: 0 }], [strip([[9, 9, 9]])]).bytes, '1')];
		const files = new Map([[one.file, made.bytes], [other.file, model([{ least: [0, 0, 0], most: [1, 2, 1], material: 0, colour: 0 }], [strip([[9, 9, 9]])]).bytes]]);
		const light = { about: one.about, use: 'light', model: other.file, switch: false, fade: null, glow: [] };
		const turn = { about: one.about, use: 'turn', model: other.file, axis: [0, 1, 0], at: [0, 0, 0], speed: 1, parts: [{ primitive: 0, triangles: [[0, 1]] }] };
		expect((await read([one, other, light, turn], files)).problems).toEqual([`light of item 2: for ${other.file}, which is none of the models of this item`, `turning parts of item 2: for ${other.file}, which is none of the models of this item`]);
		// Two things with the same file are right, and so is a thing with several.
		expect((await read([one, other, { ...other, about: one.about, variant: 1 }, light, turn], files)).problems).toEqual([]);
	});
});

describe('the seasons', () => {
	const year = (make: (name: SeasonName) => unknown) => Object.fromEntries(SEASON_NAMES.map((name) => [name, make(name)]));
	const table = { seasons: GRADES, colours: { c1: year(() => [0.1, 0.2, 0.3]) } };
	/** Invented days. */
	const days: Calendar = [{ from: '2001-02-03', season: 'summer' }, { from: '2001-04-05', season: 'autumn' }, { from: '2002-01-01', season: 'summer' }];
	it('come one after another, each from the first moment of its day', () => {
		const at = (time: string) => seasonAt(Date.parse(time), days);
		expect(['2001-02-03T00:00:00Z', '2001-04-04T23:59:59.999Z', '2001-04-05T00:00:00Z', '2001-12-31T23:59:59Z', '2002-01-01T00:00:00Z'].map(at)).toEqual(['summer', 'summer', 'autumn', 'autumn', 'summer']);
		// The last one goes on, and nothing is before the first.
		expect(['2031-01-01T00:00:00Z', '1999-01-01T00:00:00Z'].map(at)).toEqual(['summer', 'summer']);
	});
	it('have a calendar that is refused if it is empty, in another order, or has a day or a season that is none', () => {
		expect([problemOfCalendar(CALENDAR), problemOfCalendar(days)]).toEqual([null, null]);
		const day = (from: string, season = 'summer') => ({ from, season }) as Calendar[number];
		expect([[], [day('2001-04-05'), day('2001-02-03')], [day('2001-02-03'), day('2001-02-03')], [day('2001-02-30')], [day('3 February 2001')], [day('2001-02-03', 'monsoon')]].map(problemOfCalendar)).toEqual([
			'the calendar is empty', '2001-02-03 does not come after 2001-04-05', '2001-02-03 does not come after 2001-02-03', '2001-02-30 is no day', '3 February 2001 is no day', 'monsoon is no season'
		]);
		expect(() => seasonAt(0, [day('2001-02-03', 'monsoon')])).toThrow('monsoon');
	});
	describe('on a page', () => {
		const picture = (n: string, width: number, season?: SeasonName, id = '2') => ({ about: { type: 'item', id }, use: 'picture', media: 'image/webp', file: n.repeat(64), bytes: 5, width, height: width, ...(season && { season }) });
		const { index } = indexOf([picture('a', 256, 'summer'), picture('b', 256, 'autumn'), picture('c', 256), picture('d', 256, undefined, '1')] as never, () => []);
		const source = (only: SeasonName | null = null): AssetSource => ({ sample: true, index: async () => ({ ...index, only }), file: async () => null });
		const shown = async (time: string, only?: SeasonName) => {
			const { season, assets } = await forPage(source(only), Date.parse(time), days);
			const found = await readPictures(assets, ['1', '2'], 256);
			return [season, ...['1', '2'].map((id) => found[id]!.path.at(-6))];
		};
		it('the lists take the pictures of the season that the page says, on either side of a change', async () => {
			expect(await shown('2001-04-04T23:59:59Z')).toEqual(['summer', 'd', 'a']);
			expect(await shown('2001-04-05T00:00:00Z')).toEqual(['autumn', 'd', 'b']);
			expect(await shown('2002-01-01T00:00:00Z')).toEqual(['summer', 'd', 'a']);
		});
		it('a site that was made for one season keeps it', async () => {
			expect((await shown('2001-04-04T00:00:00Z', 'autumn'))[0]).toBe('autumn');
		});
		it('pictures of several seasons come through the file of the test site', () => {
			const plain = (all: typeof index.pictures) => Object.values(all).flat().map((p) => [p.about.id, p.file, p.season]);
			expect(plain(unpacked(packed(index.pictures)))).toEqual(plain(index.pictures));
		});
	});
	it('have a table that is refused with one missing, one unknown, another grade or a colour that is none', () => {
		expect(isSeasonTable(table)).toBe(true);
		const { spring, ...others } = table.colours.c1;
		expect(spring).toBeDefined();
		for (const wrong of [
			{ ...table, seasons: undefined },
			{ ...table, seasons: { ...GRADES, monsoon: GRADES.spring } },
			{ ...table, seasons: { ...GRADES, winter: GRADES.spring } },
			{ ...table, colours: { c1: others } },
			{ ...table, colours: { c1: { ...others, monsoon: [0, 0, 0] } } },
			{ ...table, colours: { c1: year(() => [0, 0]) } },
			{ ...table, colours: { c1: year(() => [0, -1, 0]) } },
			{ ...table, colours: { 'A long Name': table.colours.c1 } }
		]) expect(isSeasonTable(wrong), JSON.stringify(wrong).slice(0, 200)).toBe(false);
	});
	it('have lines: one for the table, and a picture can be of one of them', () => {
		const all = { about: { type: 'season', id: 'all' }, use: 'season', file: FILE, media: 'application/json', bytes: 9 };
		const picture = { about: line.about, use: 'picture', file: FILE, media: 'image/webp', bytes: 9, width: 256, height: 256 };
		expect([all, picture, ...SEASON_NAMES.map((season) => ({ ...picture, season }))].map(problemOfLine)).toEqual(Array(8).fill(null));
		expect([{ ...all, about: line.about }, { ...all, media: 'image/webp' }, { ...picture, season: 'monsoon' }, { ...picture, seasons: 6 }, { ...line, season: 'winter' }].map(problemOfLine)).toEqual(['about', 'media', 'season', 'seasons', 'season']);
		const { index } = indexOf([all, { ...picture, season: 'winter' }] as never, () => []);
		expect([index.season, index.pictures['item|2']![0]]).toEqual([FILE, { ...picture, season: 'winter' }]);
	});
	it('take their own pictures, and of a form without one those that are for all', () => {
		const all = [['a', 'spring'], ['a', 'winter'], ['a', undefined], ['b', undefined], ['c', 'spring'], ['d', 'winter'], ['d', 'winter']] as [string, SeasonName | undefined][];
		const take = (now: SeasonName) => { const { kept, lost } = inSeason(all, ([form]) => form, ([, season]) => season, now); return [kept.map(([form, season]) => `${form} ${season ?? 'all'}`), lost]; };
		expect(take('winter')).toEqual([['a winter', 'b all', 'd winter', 'd winter'], ['c']]);
		expect(take('spring')).toEqual([['a spring', 'b all', 'c spring'], ['d']]);
		expect(take('summer')).toEqual([['a all', 'b all'], ['c', 'd']]);
	});
	it('name the colours that a material asks for', () => {
		expect([coloursIn({ colour: 'c1' }), coloursIn({ colours: ['c1', 'c2', 'c3'], weights: 4 }), coloursIn({ cliffs: ['c4'], grass: ['c5'] })]).toEqual([['c1'], ['c1', 'c2', 'c3'], ['c4', 'c5']]);
	});
	describe('in the folder of the makers', () => {
		const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
		const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
		const WEBP = (n: number) => Uint8Array.from([...new TextEncoder().encode('RIFF0000WEBP'), n]);
		async function read(files: { line: object; bytes: Uint8Array; ending: string }[], only?: SeasonName) {
			const root = await mkdtemp(join(tmpdir(), 'space-seasons-'));
			try {
				await writeFile(join(root, 'assets.jsonl'), files.map(({ line: l, bytes }) => JSON.stringify({ ...l, file: hash(bytes), bytes: bytes.length })).join('\n'));
				for (const { bytes, ending } of files) {
					await mkdir(join(root, 'files', hash(bytes).slice(0, 2)), { recursive: true });
					await writeFile(join(root, 'files', hash(bytes).slice(0, 2), `${hash(bytes)}.${ending}`), bytes);
				}
				return await readAssets([root], sample, only);
			} finally {
				await rm(root, { recursive: true, force: true });
			}
		}
		const leaf = (season: object) => { const made = model([{ least: [0, 0, 0], most: [1, 1, 1], material: 0, colour: 0 }], [strip([[1, 2, 3]])], 1, { season }, { sheet: strip([[1, 1, 1]]), width: 1, told: true }); return { line: { ...line, triangles: made.triangles, box: made.box, dye: [] }, bytes: made.bytes, ending: 'glb' }; };
		const colours = (content: unknown) => ({ line: { about: { type: 'season', id: 'all' }, use: 'season', media: 'application/json' }, bytes: text(content), ending: 'json' });
		const picture = (n: number, season?: string) => ({ line: { about: line.about, use: 'picture', media: 'image/webp', width: 256, height: 256, ...(season && { season }) }, bytes: WEBP(n), ending: 'webp' });
		it('a model is refused that asks for a colour which the table does not have', async () => {
			expect((await read([leaf({ colour: 'c1' }), colours(table)])).problems).toEqual([]);
			expect((await read([leaf({ colours: ['c1', 'c1', 'c7'], weights: 1 }), colours(table)])).problems).toEqual([expect.stringMatching(/^colours of the seasons: 1 are missing, the first c7 of /)]);
			expect((await read([leaf({ colour: 'c1' })])).problems).toHaveLength(1);
		});
		it('a table that is none is refused', async () => {
			expect((await read([colours({ ...table, seasons: { spring: GRADES.spring } })])).problems).toEqual([expect.stringMatching(/not a file for season$/)]);
		});
		it('the pictures of other seasons are not among the files', async () => {
			const found = await read([picture(1, 'summer'), picture(2, 'autumn'), picture(3)], 'autumn');
			expect(found.index.only).toBe('autumn');
			expect([found.problems, found.files.length, found.index.pictures['item|2']!.map((p) => p.file)]).toEqual([[], 1, [hash(WEBP(2))]]);
			const without = await read([picture(1, 'summer'), picture(3)], 'autumn');
			expect([without.problems, without.index.pictures['item|2']!.map((p) => p.file)]).toEqual([[], [hash(WEBP(3))]]);
			expect((await read([picture(1, 'summer')], 'autumn')).problems).toEqual(['no picture for autumn: 1, the first item 2, 1']);
		});
		it('all pictures are there for a site that changes with the calendar', async () => {
			const found = await read([picture(1, 'summer'), picture(2, 'autumn'), picture(3)]);
			expect([found.problems, found.files.length, found.index.only, found.index.pictures['item|2']!.map((p) => p.season)]).toEqual([[], 3, null, ['summer', 'autumn', undefined]]);
			const now = CALENDAR[0]!.season;
			expect((await read([picture(1, SEASON_NAMES.find((name) => name !== now))])).problems).toEqual([`no picture for ${now}: 1, the first item 2, 1`]);
		});
	});
});

describe('fewer files', () => {
	const picture = (id: string, n: string, width: number, variant?: number) => ({ about: { type: 'item', id }, use: 'picture', media: 'image/webp', file: n.repeat(64), bytes: 5, width, height: width, ...(variant && { variant }) });
	const shape = (id: string, variant?: number) => ({ ...line, about: { type: 'item', id }, ...(variant && { variant }) });
	const fewer = (lines: unknown[]) => {
		const { index } = indexOf(lines as never, () => []);
		const files = [...new Set(Object.values(index.pictures).flat().map(placeOfFile))].map((to) => ({ from: to, to }));
		const { index: { pictures }, files: left, saved } = withoutCovered({ index, files, words: [], leftOut: 0, problems: [] } satisfies Release);
		return [Object.fromEntries(Object.entries(pictures).map(([k, l]) => [k, l.map((p) => p.width)])), left.map(({ to }) => to[0]).sort().join(''), saved];
	};
	it('leaves out the large picture of what has a model, and of nothing else', () => {
		expect(fewer([shape('2'), picture('2', 'a', 160), picture('2', 'b', 512), picture('2', 'c', 1024), picture('1', 'd', 512), picture('1', 'e', 1024)])).toEqual([{ 'item|2': [160, 512], 'item|1': [512, 1024] }, 'abde', 1]);
	});
	it('looks at each form by itself', () => {
		expect(fewer([shape('2'), picture('2', 'a', 512), picture('2', 'b', 1024), picture('2', 'c', 512, 2), picture('2', 'd', 1024, 2)])).toEqual([{ 'item|2': [512, 512, 1024] }, 'acd', 1]);
	});
	it('keeps the only one that is wide enough, and the file that another thing shows', () => {
		expect(fewer([shape('2'), picture('2', 'a', 160), picture('2', 'b', 1024)])).toEqual([{ 'item|2': [160, 1024] }, 'ab', 0]);
		expect(fewer([shape('2'), picture('2', 'a', 512), picture('2', 'b', 1024), picture('1', 'b', 1024)])).toEqual([{ 'item|2': [512], 'item|1': [1024] }, 'ab', 0]);
	});
	it('leaves out what is smaller than a sharp small one of the same form, also where no model is', () => {
		expect(fewer([picture('1', 'a', 160), picture('1', 'b', 256), picture('1', 'c', 512), picture('2', 'd', 160), picture('2', 'e', 184), picture('2', 'f', 512)])).toEqual([{ 'item|1': [256, 512], 'item|2': [160, 184, 512] }, 'bcdef', 1]);
		expect(fewer([picture('1', 'a', 160), picture('1', 'b', 160, 2), picture('1', 'c', 256, 2)])).toEqual([{ 'item|1': [160, 256] }, 'ac', 1]);
	});
	it('stops while there is still room, and says how many files there are', () => {
		expect(tooMuch({ files: 19_500, largest: 1 })).toBeNull();
		expect(tooMuch({ files: 19_501, largest: 1 })).toMatch(/19501.*20000.*19500/);
		expect(tooMuch({ files: 1, largest: 26 * 1024 * 1024 })).toMatch(/too large/);
	});
});

describe('pictures of a thing in several forms', () => {
	const about = { type: 'item', id: '2' };
	const picture = (n: string, variant: number, rarity: string) => ({ about, use: 'picture', media: 'image/webp', file: n.repeat(64), bytes: 5, width: 512, height: 512, variant, rarity });
	it('shows the usual one where there is room for one, whatever comes first in the folder', async () => {
		const lines = [picture('b', 6, 'mythic'), picture('a', 1, 'common'), picture('c', 3, 'rare')];
		const { index } = indexOf(lines as never, () => []);
		expect(index.pictures['item|2']!.map((p) => p.rarity)).toEqual(['common', 'rare', 'mythic']);
		const source: AssetSource = { sample: true, index: async () => index, file: async () => null };
		expect((await readPictures(source, ['2'], 512))['2']!.path).toContain('a'.repeat(64));
	});
	const looksOf = async (lines: unknown[]) => {
		const source: AssetSource = { sample: true, index: async () => indexOf(lines as never, () => []).index, file: async () => null };
		return { looks: await readLooks(source, '2'), usual: (await readPictures(source, ['2'], 512))['2'] };
	};
	it('gives each grade with its own picture, the usual one marked', async () => {
		const { looks } = await looksOf([picture('c', 7, 'lunker'), picture('b', 2, 'uncommon'), { ...picture('d', 2, 'uncommon'), width: 160, height: 160 }, picture('a', 1, 'common')]);
		expect(looks.map((l) => [l.rarity, l.usual, l.small.width, l.large.width, l.model])).toEqual([['common', true, 512, 512, null], ['uncommon', false, 160, 512, null], ['lunker', false, 512, 512, null]]);
	});
	it('never takes the rarest look for the thing in general', async () => {
		const { looks, usual } = await looksOf([picture('c', 7, 'lunker')]);
		expect(usual).toBeUndefined();
		expect(looks.map((l) => [l.rarity, l.usual])).toEqual([['lunker', false]]);
	});
	it('has no choice where there is one look, or all are the same', async () => {
		expect((await looksOf([picture('a', 1, 'common')])).looks).toEqual([]);
		expect((await looksOf([picture('a', 1, 'common'), picture('a', 2, 'rare')])).looks).toEqual([]);
		expect((await looksOf([])).looks).toEqual([]);
	});
	it('names only a rarity that is one', () => {
		expect(problemOfLine(picture('a', 1, 'common'))).toBeNull();
		expect(problemOfLine(picture('a', 7, 'lunker'))).toBeNull();
		expect(problemOfLine(picture('a', 1, 'huge'))).toBe('rarity');
	});
});
describe('the light of the 3D view', () => {
	/** Colours of dyes, and what the running game showed of them in its menus, in winter. The measured tone was fitted to furniture in the sun; the worn things below were not part of that. The read one is fitted to none of them. */
	type Colour = [number, number, number];
	const read = (dye: Colour, drawn: Colour, how: Parameters<typeof lightOn>[0] = {}) => lit(dye.map((c) => c / 255) as Colour, lightOn(how), GRADES.winter).map((c, i) => Math.abs(c - drawn[i]! / 255));
	const away = (dye: Colour, drawn: Colour, ...how: [Colour?, number?]) => measured(dye.map((c) => c / 255) as Colour, ...how).map((c, i) => Math.abs(c - drawn[i]! / 255));
	it.each<[Colour, Colour]>([
		[[87, 27, 33], [128, 12, 33]],
		[[88, 60, 47], [113, 58, 30]],
		[[125, 149, 132], [147, 215, 194]],
		[[135, 147, 83], [170, 212, 64]],
		[[152, 129, 105], [200, 171, 137]],
		[[158, 151, 151], [216, 210, 222]],
		[[193, 192, 174], [243, 231, 207]],
		[[207, 149, 55], [255, 199, 2]]
	])('shows the dye %j about as the game does, %j', (dye, drawn) => {
		for (const [i, off] of away(dye, drawn).entries()) expect(off, String(i)).toBeLessThan(0.11);
		for (const [i, off] of read(dye, drawn).entries()) expect(off, String(i)).toBeLessThan(0.11);
	});
	it.each<[Colour, Colour]>([
		[[147, 90, 56], [244, 136, 28]],
		[[168, 165, 156], [255, 253, 244]],
		[[125, 108, 93], [197, 173, 147]]
	])('shows what a person wears brighter, %j as %j', (dye, drawn) => {
		for (const [i, off] of away(dye, drawn, [1 + OWN, 1 + OWN, 1 + OWN]).entries()) expect(off, String(i)).toBeLessThan(0.08);
		for (const [i, off] of read(dye, drawn, { own: OWN }).entries()) expect(off, String(i)).toBeLessThan(0.08);
	});
	it.each<[Colour, Colour]>([
		[[158, 151, 151], [108, 109, 130]],
		[[125, 149, 132], [60, 113, 108]],
		[[193, 192, 174], [135, 147, 145]]
	])('has a shade like that of the game, %j out of the sun as %j', (dye, shady) => {
		for (const [i, off] of away(dye, shady, [...DIM]).entries()) expect(off, String(i)).toBeLessThan(0.08);
		for (const [i, off] of read(dye, shady, { sunny: false }).entries()) expect(off, String(i)).toBeLessThan(0.08);
	});
	it('spreads the colours of a resident less than those of a thing', () => {
		const spread = (strong: number) => { const c = measured([0.3, 0.4, 0.5], [1, 1, 1], strong); return c[2] - c[0]; };
		expect(spread(STRONG.resident)).toBeLessThan(spread(STRONG.thing));
		expect(spread(STRONG.resident)).toBeGreaterThan(spread(1));
		expect(measured([0.4, 0.4, 0.4], [1, 1, 1], STRONG.resident)).toEqual(measured([0.4, 0.4, 0.4]));
	});
	it('shows what glows as the lamp of the game', () => {
		for (const off of away([249, 213, 77], [255, 255, 125], DIM.map((c) => 5 * c) as Colour, 1)) expect(off).toBeLessThan(0.05);
		for (const off of read([249, 213, 77], [255, 255, 125], { sunny: false, more: 5 })) expect(off).toBeLessThan(0.05);
	});
	it('takes a weak channel away as the game does, but not from a colour stronger than the measured ones', () => {
		const shown = (...c: Colour) => measured(c.map((v) => v / 255) as Colour).map((v) => Math.round(v * 255));
		expect(shown(207, 149, 55)[2]).toBe(0);
		for (const strong of [[102, 242, 109], [235, 53, 40], [255, 131, 54]] as Colour[]) {
			for (const [i, c] of shown(...strong).entries()) expect(c, strong.join()).toBeGreaterThanOrEqual(Math.min(strong[i]!, 250));
		}
		for (const c of [[0.6, 0.3, 0.04], [0.9, 0.8, 0.6], [0.2, 0.2, 0.2]] as Colour[]) expect(held(c, STRONG.thing)).toBe(STRONG.thing);
	});
	it('fades that out without a jump', () => {
		// Just above black the numbers of sRGB are steep: one step of the dye is up to 0.08 there.
		const all = Array.from({ length: 256 }, (_, i) => measured([(0.42 * i) / 255, i / 255, (0.45 * i) / 255]));
		for (let i = 1; i < all.length; i++) for (const c of [0, 1, 2]) expect(Math.abs(all[i]![c]! - all[i - 1]![c]!), `${i}`).toBeLessThan(0.08);
	});
	it('gets brighter without a step and never reaches full white', () => {
		const all = Array.from({ length: 101 }, (_, i) => measured([i / 100, i / 100, i / 100])[0]);
		for (let i = 1; i < all.length; i++) expect(all[i]! - all[i - 1]!).toSatisfy((d: number) => d > 0 && d < 0.05);
		expect(all.at(-1)).toBeLessThan(1);
	});
	it('gets brighter without a step in every season, but for less than one can see where the grades of dark and middle colours meet', () => {
		for (const [name, season] of Object.entries(GRADES)) for (const sunny of [true, false]) {
			const all = Array.from({ length: 256 }, (_, i) => lit([i / 255, i / 255, i / 255], lightOn({ sunny }), season));
			for (let i = 1; i < all.length; i++) for (const c of [0, 1, 2]) expect(all[i]![c]! - all[i - 1]![c]!, `${name} ${i}`).toSatisfy((d: number) => d > -0.001 && d < 0.05);
		}
	});
	it('is the same at noon of every season, and the nights are of three kinds', () => {
		const of = (how: Parameters<typeof lightOn>[0]) => SEASON_NAMES.map((season) => JSON.stringify([lightOn({ ...how, season }), lightOn({ ...how, season, sunny: false })]));
		expect(new Set(of({})).size).toBe(1);
		const [spring, summer, autumn, early, winter, late] = of({ night: true });
		expect([summer, early, late]).toEqual([spring, autumn, winter]);
		expect(new Set([spring, autumn, winter]).size).toBe(3);
	});
	it.each(SEASON_NAMES)('has the moon in the place of the sun by night, and nothing of the light and the grade of the preview: %s', (season) => {
		const shown = (light: Colour) => lit([0.6, 0.6, 0.6], light, GRADES[season], true);
		const [moon, shade] = [lightOn({ night: true, season }), lightOn({ night: true, sunny: false, season })] as [Colour, Colour];
		expect(shade).toEqual(NIGHTS[season].horizon);
		for (const c of [0, 1, 2] as const) expect(moon[c] - shade[c]).toBeCloseTo(NIGHTS[season].sun[c]);
		// Blue, and darker than by day, in the shade much more so. Only where the moon does not shine it is nearly grey in two of them.
		for (const light of GRADES[season] === GRADES.autumn ? [moon] : [moon, shade]) expect(shown(light)).toEqual(shown(light).toSorted((a, b) => a - b));
		const day = [lit([0.6, 0.6, 0.6], lightOn(), GRADES[season]), lit([0.6, 0.6, 0.6], lightOn({ sunny: false }), GRADES[season])] as const;
		const mean = (c: readonly number[]) => (c[0]! + c[1]! + c[2]!) / 3;
		expect(mean(shown(moon))).toBeLessThan(mean(day[0]));
		expect(mean(shown(shade))).toBeLessThan(mean(day[1]));
		expect(mean(shown(moon)) - mean(shown(shade))).toBeGreaterThan(0.2);
		const dark = [0.05, 0.05, 0.05] as Colour;
		expect(lit(dark, [1, 1, 1], GRADES[season], true)[1]).toBeLessThan(lit(dark, [1, 1, 1], GRADES[season])[1]);
	});
	it('spreads the more of a light the brighter it is, at most all of it, and only a part of that over the picture', () => {
		expect(spreads([0, 0, 0])).toEqual([0, 0, 0]);
		for (const [c, i] of [[0.02, 0.26], [0.5, 0.5], [1, 0.75], [1.5, 1], [8, 1]] as const) expect(spreads([c, c, c])[1] / c).toBeCloseTo(i);
		// Green is brighter than blue.
		expect(spreads([0, 1, 0])[1]).toBeGreaterThan(spreads([0, 0, 1])[2]);
		const all = [0, 1, 2].map((c) => BLOOM.bells.reduce((sum, { strong }) => sum + strong[c as 0 | 1 | 2], 0));
		for (const c of all) expect(c).toSatisfy((n: number) => n > 0.2 && n < 0.35);
	});
	it('spreads in six widths, the wide ones less far in a picture with more points', () => {
		for (const [points, wanted] of [[1024, [0.03, 0.1, 0.2, 0.484, 0.969, 1.938]], [1920, [0.03, 0.065, 0.129, 0.258, 0.517, 1.033]], [100, [0.03, 0.1, 0.2, 1, 3, 6.4]]] as const)
			for (const [i, wide] of bellsOf(points).entries()) expect(wide, `${points} points, bell ${i}`).toBeCloseTo(wanted[i]!, 3);
	});
	it('lets a lamp get weaker to nothing at its radius, sooner with a large exponent', () => {
		const lamp = { radius: 2.5, exponent: 1 };
		expect(reaches(0, lamp)).toBe(1);
		expect(reaches(1.25, lamp)).toBeCloseTo(0.75);
		expect(reaches(2.5, lamp)).toBe(0);
		expect(reaches(4, { radius: 2.5, exponent: 2 })).toBe(0);
		// A wide one with a very large exponent is as good as gone long before its radius.
		expect(reaches(1, { radius: 100, exponent: 3000 })).toBeCloseTo(Math.exp(-0.3), 3);
		expect(reaches(5, { radius: 100, exponent: 3000 })).toBeLessThan(0.001);
	});
	it('has all light but that of the sun more often where a thing glows', () => {
		const [sun, shade] = [lightOn(), lightOn({ sunny: false })];
		for (const c of [0, 1, 2] as const) {
			expect(sun[c]).toBeGreaterThan(shade[c]);
			expect(lightOn({ sunny: false, more: 5 })[c]).toBeCloseTo(5 * shade[c]);
			expect(lightOn({ more: 5 })[c]).toBeCloseTo(sun[c] + 4 * shade[c]);
		}
	});
});

describe('the mirror', () => {
	const at = (turn: number, more = {}) => otherSide({ things: [], ...START_PERSON, turn, ...more });
	it('has the back while one sees the front, and the front while one sees the back', () => {
		for (const turn of [0, 20, 109, 291, 359]) expect(at(turn).turn, String(turn)).toBe(START_PERSON.turn + 180);
		for (const turn of [111, 180, 200, 289]) expect(at(turn).turn, String(turn)).toBe(START_PERSON.turn);
	});
	it('always has the whole figure, with the same clothes and pose', () => {
		const person = { pose: 'walk', skin: null };
		expect(at(20, { near: 5, lift: 80, person })).toEqual({ things: [], ...START_PERSON, turn: 200, person });
	});
});
