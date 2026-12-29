import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveView, VIEWS as PAGES } from '../../src/lib/contracts/views.ts';
import { PLANS } from '../../src/lib/waystation/garden.ts';
import { pack, unpack } from '../../src/lib/waystation/pack.ts';
import { isHosted, PLACES, placeBehind } from '../../src/lib/waystation/places.ts';
import { FOLK, TALK } from '../../src/lib/waystation/talk.ts';
import { placeInPicture, signOf, viewOf } from '../../src/lib/waystation/views.ts';

const page = readFileSync(new URL('../../src/routes/[locale]/+page.svelte', import.meta.url), 'utf8');

describe('the island', () => {
	it('leads to pages that exist, each place once', () => {
		for (const { path } of PLACES) expect(resolveView(path.split('?')[0]!)?.view, path).toBeTruthy();
		expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
		expect(new Set(PLACES.map((p) => p.path)).size).toBe(PLACES.length);
		for (const { places } of Object.values(PLANS)) expect(Object.keys(places).sort()).toEqual(PLACES.map((p) => p.id).sort());
	});
	it('calls the world and the first steps the same at the entrance and on their page', () => {
		for (const id of ['world', 'start'] as const) {
			const { path, title } = PLACES.find((p) => p.id === id)!;
			expect(resolveView(path)!.view.title).toEqual(title);
		}
	});
	it('has somebody at each place who leads on to its page, in both languages', () => {
		// The desk with the records is the only place where nobody is.
		expect(PLACES.filter(({ id }) => !isHosted(id)).map(({ id, path }) => [id, resolveView(path)!.view.id])).toEqual([['records', 'I03V']]);
		for (const { id, path } of PLACES) {
			if (!isHosted(id)) continue;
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
		for (const { id } of PAGES) expect(viewOf('wide', placeBehind(id, false)).high).toBeGreaterThan(0);
		expect(placeBehind(null, false)).toBe('home');
		expect(placeBehind(resolveView('items')!.view.id, true)).toBe('songs');
		expect(placeBehind(resolveView('items')!.view.id, false)).toBe('items');
	});
	it.each([['wide', /./], ['high', /@media \(max-aspect-ratio: 1\/1\) \{/]] as const)('has each sign where its place is in the picture: %s', (plan, begins) => {
		const rules = page.slice(page.search(/<style>/)).slice(page.slice(page.search(/<style>/)).search(begins));
		for (const { id } of PLACES) {
			const { left, top } = placeInPicture(signOf(plan, id), plan);
			const written = new RegExp(`\\t\\.${id} \\{\\s*left: ([\\d.]+)%;\\s*top: ([\\d.]+)%;`).exec(rules);
			expect(written, id).not.toBeNull();
			expect(Number(written![1]), id).toBeCloseTo(left, 1);
			expect(Number(written![2]), id).toBeCloseTo(top, 1);
		}
	});
	it('comes back from its pack as it went in, and a broken pack is refused', () => {
		const models = new Map([['a', new Uint8Array([1, 2, 3])], ['名前', new Uint8Array()], ['b', new Uint8Array(5).fill(9)]]);
		const packed = pack(models);
		const back = unpack(packed);
		expect(back.names.map((name) => [name, [...back.get(name)!]])).toEqual([...models].map(([name, bytes]) => [name, [...bytes]]));
		expect(() => unpack(packed.slice(0, -1))).toThrow();
	});
});
