/** Songs: their page, their list, what the player gets, and how it turns notes into time. */
import { describe, expect, it } from 'vitest';
import { indexOf, problemOfLine } from '../../src/lib/contracts/assets.ts';
import { isInstrument, isScore, type Score } from '../../src/lib/contracts/songs.ts';
import type { Slot, WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { clockOf, foldInto, lateness, levelAt, levels, limit, songOf, zoneOf } from '../../src/lib/songs/engine.ts';
import { waysTo, type Way } from '../../src/lib/songs/ways.ts';
import { clockText } from '../../src/lib/songs/words.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { readForPlayer } from '../../src/lib/server/assets/songs.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const FILE = 'ab'.repeat(32);
const main = async (path: string, ...rest: [Parameters<typeof openPage>[1]?]) => {
	const { body, status } = await openPage(path, ...rest);
	const words = (e: Parameters<typeof textOf>[0]) => textOf(e).replace(/\s+/g, ' ').trim();
	return {
		status,
		text: words(body),
		song: elements(body, 'section').find((s) => s.attributes['aria-labelledby'] === 'song-title'),
		words,
		cards: elements(body, 'section').map(words),
		hrefs: elements(body, 'a').map((a) => a.attributes.href),
		headings: elements(body, 'h2').map(words),
		hear: elements(body, 'button').filter((b) => 'data-hear' in b.attributes),
		rows: elements(body, 'li').filter((l) => 'data-keys' in l.attributes)
	};
};
const item = (change: (item: WebItem) => void, id = '2') =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === 'item' && e.id === id) change(e);
	});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const s = m.songs;
	const path = `/${locale}/items/2`;
	it('the card of a song has one large button, how long it is and its price; what is not sure stands at its end', async () => {
		const { song, words, text, hear } = await main(path);
		for (const said of [s.off, `${s.lengthWord} 0:07`]) expect(words(song!)).toContain(said);
		// How fast it is stands once, among the details.
		expect(words(song!)).not.toContain(s.pace(120, true));
		for (const said of [s.pace(120, true), s.special, s.invented, s.season, m.method.buy]) expect(text).toContain(said);
		expect(hear.filter((b) => b.attributes['data-hear'] === `/${locale}/songs/2`)).toHaveLength(1);
		// Nothing of it is there to be saved.
		for (const tag of ['audio', 'a']) for (const e of elements(song!, tag)) expect([tag, e.attributes.href?.startsWith('/assets/'), 'download' in e.attributes]).toEqual(['a', false, false]);
	});
	it('a song without notes here says so and keeps the rest', async () => {
		const { song, words, text, hear } = await main(path, item(() => {}));
		expect(words(song!)).toContain(s.silent);
		expect(text).toContain(m.method.buy);
		expect(hear).toEqual([]);
	});
	it('what is not known is said', async () => {
		const none = await main(path, item((e) => ((e.acquisition = []), (e.song = { state: 'unknown', value: null, reasons: [] }))));
		expect(none.text).toContain(s.noWay);
		const free = await main(path, item((e) => (e.acquisition = e.acquisition.filter((a) => a.method !== 'buy'))));
		expect(free.text).toContain(s.noPrice);
		const shop = await main(path, item((e) => (e.acquisition = e.acquisition.filter((a) => a.method === 'buy').map((a) => ({ ...a, via: { state: 'not_given' } })))));
		expect(shop.text).toContain(s.sellerUnknown);
	});
	it('the same price without a seller is none of its own where a seller is named with it', () => {
		const way = (via: object) => ({ method: 'buy', via, level: null, costs: [7] }) as unknown as Way;
		const sold = way({ state: 'resolved', ref: { type: 'character', id: '3' } });
		expect(waysTo([way({ state: 'not_given' }), sold]).prices).toEqual([sold]);
		expect(waysTo([way({ state: 'not_given' })]).prices).toHaveLength(1);
	});
	it('beside the card of a song stands the list that the reader came from, with this song chosen', async () => {
		const list = await main(`/${locale}/items?songs=all`);
		const href = list.hrefs.find((h) => h?.startsWith(`/${locale}/items/2`))!;
		expect(href).toContain('from=items%3Fsongs%3Dall');
		const card = await main(href);
		expect([card.rows.length, card.hear.length]).toEqual([1, 2]);
		expect(card.hrefs).toContain(`/${locale}/items?songs=all`);
	});
	it('an item that is no song has nothing of it, and an instrument says which part it plays', async () => {
		const pipe = await main(`/${locale}/items/1`);
		expect(pipe.song).toBeUndefined();
		expect(pipe.headings).toContain(s.prefers);
		expect(pipe.hrefs).toContain(`/${locale}/items?songs=all`);
	});
	it('the list has each song with its price, and is found from the items and the guide', async () => {
		const list = await main(`/${locale}/items?songs=all`);
		expect(list.text).toContain(s.found('1'));
		expect(list.cards.join()).toContain(`${s.lengthWord} 0:07`);
		// It costs one of several things, which is too much for a few words.
		expect(list.cards.join()).toContain(s.priceThere);
		expect(list.hear.map((b) => [b.attributes['data-hear'], 'hidden' in b.attributes])).toEqual([[`/${locale}/songs/2`, true]]);
		// What works without a script, and what does not.
		expect(list.text).toContain(s.listOff);
		expect(list.hrefs.some((h) => h?.startsWith(`/${locale}/items/2`))).toBe(true);
		for (const way of ['items', 'guide/start?show=lists']) expect((await main(`/${locale}/${way}`)).hrefs, way).toContain(`/${locale}/items?songs=all`);
		const none = await main(`/${locale}/items?songs=all`, item((e) => (e.song = null)));
		expect(none.text).toContain(s.noneHere);
	});
	it('a song is found by a part of its name in any language, and what is not found is said', async () => {
		const rows = async (q: string) => {
			const { text, rows } = await main(`/${locale}/items?songs=all&q=${encodeURIComponent(q)}`);
			return [rows.filter((r) => !('hidden' in r.attributes)).length, text.includes(s.nothing)];
		};
		const names = sample.texts.filter((t) => t.ref.type === 'item' && t.ref.id === '2' && t.field === 'name' && t.part === null);
		expect(names.length).toBeGreaterThan(1);
		for (const { text } of names) expect(await rows(text.slice(1).toUpperCase()), text).toEqual([1, false]);
		expect(await rows('zzz')).toEqual([0, true]);
		expect(await rows(' ')).toEqual([1, false]);
	});
	it('a price or a way that is not known is said in the list', async () => {
		const list = (change: (e: WebItem) => void) => main(`/${locale}/items?songs=all`, item(change));
		expect((await list((e) => (e.acquisition = []))).text).toContain(s.wayUnknown);
		expect((await list((e) => (e.acquisition = e.acquisition.filter((a) => a.method === 'buy').map((a) => ({ ...a, costs: null }))))).text).toContain(s.priceUnknown);
		expect((await list((e) => (e.acquisition = e.acquisition.map((a) => ({ ...a, method: 'quest_reward', costs: null }))))).text).toContain(m.method.quest_reward);
		const plain = (c: Slot) => c.kind === 'target' && !c.conditional && c.target.state === 'resolved';
		const dear = await list((e) => (e.acquisition = e.acquisition.filter((a) => a.method === 'buy').map((a) => ({ ...a, costs: [{ ...e.acquisition.flatMap((o) => o.costs ?? []).find(plain)!, quantity: { state: 'given', value: 25000 } }] }))));
		expect(dear.text).toMatch(/25,000/);
		const silent = await list(() => {});
		expect(silent.hear).toEqual([]);
		expect(silent.text).toContain(s.silentShort);
	});
	it('another choice or page of the list is not there', async () => {
		for (const query of ['?songs=some', '?songs=all&page=2']) expect((await main(`/${locale}/items${query}`)).status, query).toBe(404);
	});
});

describe('what the player gets', () => {
	const ask = (id: string, assets = sampleAssets) => sampleReader.read((source) => readForPlayer(source, assets, id, 'ja'));
	it('is the notes and the instruments with their names', async () => {
		const got = (await ask('2'))!;
		expect(got.score).toMatch(/^\/assets\/..\/[0-9a-f]{64}\.json$/);
		expect(got.instruments.map((i) => [i.id, i.beat, i.first, i.sounds.length])).toEqual([['1', false, ['melody', 'bass'], 0], ['2', true, ['rhythm'], 1]]);
		for (const { name } of got.instruments) expect(name).not.toMatch(/^#/);
	});
	it('is nothing for another thing, or without files', async () => {
		expect([await ask('1'), await ask('999'), await ask('2', noAssets)]).toEqual([null, null, null]);
	});
	it('is what the files of the sample hold', async () => {
		const { scores, instruments } = await sampleAssets.index();
		const read = async (line: { file: string; media: 'application/json' }) => JSON.parse(new TextDecoder().decode((await sampleAssets.file(line))!.body as Uint8Array<ArrayBuffer>)) as unknown;
		const score = await read(Object.values(scores)[0]!);
		expect(isScore(score)).toBe(true);
		expect(songOf(score as Score).seconds).toBeCloseTo(Object.values(scores)[0]!.seconds, 6);
		for (const line of instruments) expect(isInstrument(await read(line))).toBe(true);
	});
});

const SCORE: Score = { version: 1, ppq: 100, tempo: [0, 500_000, 200, 1_000_000], end: 400, parts: [{ part: 'melody', notes: [0, 100, 60, 0, 100, 64, 300, 50, 200 - 100] }] };
describe('the notes', () => {
	it('stand in the time of the song, over a change of the tempo', () => {
		const at = clockOf(SCORE);
		expect([0, 100, 200, 300, 400].map(at)).toEqual([0, 0.5, 1, 2, 3]);
		const song = songOf(SCORE);
		expect(song.seconds).toBe(3);
		expect(song.parts[0]!.notes).toEqual([
			{ from: 0, to: 0.5, note: 60, string: 0, before: null, next: 2 },
			{ from: 0, to: 0.5, note: 64, string: 1, before: null, next: 2 },
			{ from: 2, to: 2.5, note: 100, string: 0, before: { from: 0, to: 0.5 }, next: Infinity }
		]);
		expect(song.beats).toHaveLength(4);
		expect(songOf(SCORE).beats).toEqual(song.beats);
	});
	it('move by octaves into what an instrument has, and take the zone below', () => {
		expect([30, 48, 60, 84, 97].map((n) => foldInto(n, [48, 84]))).toEqual([54, 48, 60, 84, 73]);
		const zones = [36, 42, 50].map((root) => ({ root, takes: [] }));
		expect([30, 36, 41, 42, 49, 60].map((n) => zoneOf(zones, n))).toEqual([0, 0, 0, 1, 1, 2]);
	});
	it.each([['version', 2], ['ppq', 0], ['tempo', [5, 500_000]], ['tempo', [0]], ['end', -1], ['parts', []], ['parts', [{ part: 'choir', notes: [0, 1, 2] }]], ['parts', [{ part: 'melody', notes: [0, 1] }]], ['parts', [{ part: 'melody', notes: [0, 1, 128] }]], ['title', 'x']])('of a file are refused for %s %j', (key, value) => {
		expect(isScore(SCORE)).toBe(true);
		expect(isScore({ ...SCORE, [key]: value })).toBe(false);
	});
	it('are told in minutes', () => expect([0, 9.9, 61, 600].map(clockText)).toEqual(['0:00', '0:09', '1:01', '10:00']));
});

describe('the level of a wave', () => {
	const shape = { attack: 0.01, decay: 0.2, hold: 0.5, release: 0.1, fall: 1, ease: 0.05 };
	it('goes up in a straight line, down to what is held, and to nothing', () => {
		const line = levels(shape, 1, 0);
		expect([0, 0.005, 0.01].map((at) => levelAt(line, at))).toEqual([0, 0.5, 1]);
		expect(levelAt(line, 0.99)).toBeCloseTo(0.5, 3);
		for (const [i, [, level]] of line.entries()) if (i > 1) expect(level).toBeLessThanOrEqual(line[i - 1]![1]);
		expect(line.at(-1)![1]).toBe(0);
		expect(levelAt(line, 9)).toBe(0);
	});
	it('begins where the note before it still is', () => {
		const line = levels(shape, 1, 0.6);
		expect([0, 0.005, 0.01].map((at) => levelAt(line, at))).toEqual([0.6, expect.closeTo(0.8, 6), 1]);
	});
	it('of a note shorter than the way up does not reach the top', () => expect(Math.max(...levels(shape, 0.005, 0).map((p) => p[1]))).toBeCloseTo(0.5, 6));
});

describe('the limit of the sum of all parts', () => {
	const curve = [...limit()];
	const middle = (curve.length - 1) / 2;
	const sums = curve.map((_, i) => ((i - middle) / middle) * 4);
	it('leaves alone what is below it', () => {
		const low = sums.flatMap((sum, i) => (Math.abs(sum) <= 0.9 ? [curve[i]! - sum] : []));
		expect(low.length).toBeGreaterThan(500);
		expect(Math.max(...low.map(Math.abs))).toBeLessThan(1e-7);
	});
	it('never gives out full scale, never less for more, and has no corner', () => {
		expect(Math.max(...curve.map(Math.abs))).toBeLessThan(1);
		const steps = curve.slice(1).map((y, i) => y - curve[i]!);
		expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
		expect(Math.max(...steps.slice(1).map((s, i) => Math.abs(s - steps[i]!)))).toBeLessThan(steps[middle]! / 20);
	});
});

describe('a file of sounds', () => {
	const RATE = 32_000;
	const withTone = (at: number, loud = 0.5) => {
		const data = new Float32Array(RATE);
		const size = 0.004 * RATE;
		for (let i = 0; i < size; i++) data[Math.round(at * RATE) + i] = loud * Math.sin((2 * Math.PI * 2000 * i) / RATE) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
		return { sampleRate: RATE, getChannelData: () => data };
	};
	it('tells how far a browser has moved it', () => {
		for (const late of [0, 0.0128, 0.066]) expect(lateness(withTone(0.05 + late), 0.05)).toBeCloseTo(late, 4);
		expect(lateness(withTone(0.05, 0), 0.05)).toBe(0);
	});
});

describe('the lines of the makers', () => {
	const about = { type: 'item', id: '2' };
	const score = { about, use: 'score', file: FILE, media: 'application/json', bytes: 9, seconds: 3 };
	const sounds = { about, use: 'sounds', file: FILE, media: 'audio/mp4', bytes: 9, seconds: 3 };
	const instrument = { about, use: 'instrument', file: FILE, media: 'application/json', bytes: 9, beat: true, first: ['rhythm'], sounds: [{ file: FILE, bytes: 9 }] };
	it('are accepted as agreed, and only what readers may see is in the index', () => {
		expect([score, sounds, instrument].map(problemOfLine)).toEqual([null, null, null]);
		const all = [score, sounds, instrument] as Parameters<typeof indexOf>[0];
		const { index } = indexOf(all, () => []);
		expect([Object.keys(index.scores), index.instruments.length]).toEqual([['item|2'], 1]);
		expect(indexOf(all, () => null)).toMatchObject({ leftOut: 3, index: { scores: {}, instruments: [] } });
	});
	it.each([[score, 'media', 'audio/mp4'], [score, 'seconds', 0], [sounds, 'media', 'audio/ogg'], [instrument, 'beat', 1], [instrument, 'first', ['choir']], [instrument, 'sounds', [{ file: '../x', bytes: 1 }]]])('of %o are refused for %s', (line, key, value) =>
		expect(problemOfLine({ ...line, [key]: value })).toBe(key)
	);
});
