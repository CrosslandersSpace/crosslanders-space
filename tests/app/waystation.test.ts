import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveView, VIEWS as PAGES } from '../../src/lib/contracts/views.ts';
import { pack, unpack } from '../../src/lib/waystation/pack.ts';
import { PLACES, placeBehind } from '../../src/lib/waystation/places.ts';
import { FOLK, TALK } from '../../src/lib/waystation/talk.ts';
import { placeInPicture, SIGNS, VIEWS } from '../../src/lib/waystation/views.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const page = readFileSync(new URL('../../src/routes/[locale]/+page.svelte', import.meta.url), 'utf8');

describe('the island', () => {
	it('leads to pages that exist, each place once', () => {
		for (const { path } of PLACES) expect(resolveView(path.split('?')[0]!)?.view, path).toBeTruthy();
		expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
		expect(new Set(PLACES.map((p) => p.path)).size).toBe(PLACES.length);
		expect(Object.keys(VIEWS).sort()).toEqual(['home', ...PLACES.map((p) => p.id)].sort());
	});
	it.each(['ja', 'en'] as const)('calls each place the same at the entrance and on its page (%s)', async (locale) => {
		for (const { path, title } of PLACES) {
			const { body } = await openPage(`/${locale}/${path}`);
			expect(elements(body, 'h1').map(textOf), path).toEqual([title[locale]]);
		}
	});
	it('has somebody at each place who leads on to its page, in both languages', () => {
		for (const { id, path } of PLACES) {
			const { who, hi, asks = [], folk, doors } = TALK[id];
			expect(doors.map((d) => d.path), id).toContain(path);
			for (const { path: door } of doors) expect(resolveView(door.split('?')[0]!)?.view, door).toBeTruthy();
			const words = [who, hi, ...asks.flatMap((a) => [a.ask, a.answer]), ...(folk ? [folk.ask, folk.answer] : []), ...doors.map((d) => d.words)];
			for (const { ja, en } of [...words, ...(folk ? FOLK.flatMap((f) => [f.who, f.about]) : [])]) {
				expect(ja.trim() && en.trim(), id).toBeTruthy();
				// Short enough to be read over the scene on a phone.
				expect(Math.max(ja.length, en.length / 2.5), ja).toBeLessThanOrEqual(110);
			}
		}
	});
	it('stands behind every page', () => {
		for (const { id } of PAGES) expect(VIEWS).toHaveProperty(placeBehind(id, false));
		expect(placeBehind(null, false)).toBe('home');
		expect(placeBehind(resolveView('items')!.view.id, true)).toBe('songs');
		expect(placeBehind(resolveView('items')!.view.id, false)).toBe('items');
	});
	it('has each sign where its place is in the picture', () => {
		for (const { id } of PLACES) {
			const { left, top } = placeInPicture(SIGNS[id]);
			const written = new RegExp(`\\t\\.${id} \\{\\s*left: ([\\d.]+)%;\\s*top: ([\\d.]+)%;`).exec(page);
			expect(written, id).not.toBeNull();
			expect(Number(written![1]), id).toBeCloseTo(left, 1);
			expect(Number(written![2]), id).toBeCloseTo(top, 1);
		}
	});
	it('comes back from its pack as it went in, and a broken pack is refused', () => {
		const models = new Map([['a', new Uint8Array([1, 2, 3])], ['名前', new Uint8Array()], ['b', new Uint8Array(5).fill(9)]]);
		const packed = pack(models);
		expect([...unpack(packed)].map(([name, bytes]) => [name, [...bytes]])).toEqual([...models].map(([name, bytes]) => [name, [...bytes]]));
		expect(() => unpack(packed.slice(0, -1))).toThrow();
	});
});
