/** Where one goes on from a thing: to the others of its set, and from a dye to what takes it. */
import { describe, expect, it } from 'vitest';
import type { WebItem, WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { oneOfEach, readGoes, SHOWN } from '../../src/lib/server/read-model/goes.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const [SET, HATS, SHOES] = [901, 902, 903];
const isItem = (id: string) => (e: WebProjection['entities'][number]): e is WebItem => e.type === 'item' && e.id === id;
/** An invented set of 14 things from 901: hats, and from 911 on shoes. The last one has no name. */
const addSet = (copy: WebProjection) => {
	copy.labels.push({ label: SET, locale: 'en', text: 'Invented Garden' }, { label: HATS, locale: 'en', text: 'Invented hats' }, { label: SHOES, locale: 'en', text: 'Invented shoes' });
	const like = copy.entities.find(isItem('2'))!;
	for (let id = 901; id < 915; id++) {
		copy.entities.push({ ...like, id: String(id), kind: 'clothes', systems: {}, acquisition: [], uses: [], classification: [{ kind: 'series', label: { state: 'resolved', label: SET } }, { kind: 'clothing_part', label: { state: 'resolved', label: id < 911 ? HATS : SHOES } }] });
		if (id < 914) copy.texts.push({ ref: { type: 'item', id: String(id) }, part: null, field: 'name', locale: 'en', text: `Invented ${id}` });
	}
};
const withSet = changed(addSet);
const source = createMemorySource((() => { const copy = structuredClone(sample); addSet(copy); return copy; })());
const idsOf = (things: { target: { state: string } }[]) => things.map(({ target }) => (target as unknown as { ref: { id: string } }).ref.id);
const part = (body: Element, id: string) => elements(body, 'section').findLast((s) => elements(s, 'h2').some((h) => h.attributes.id === id));

describe('from a thing to others', () => {
	it('takes one of each part before a second one, and what is like the thing itself last', () => {
		const parts: Record<string, number | null> = { a: 1, b: 1, c: 1, d: 2, e: 2, f: null };
		expect(oneOfEach(Object.keys(parts), (id) => parts[id]!, 1)).toEqual(['d', 'f', 'a', 'e', 'b', 'c']);
		expect(oneOfEach([], () => null)).toEqual([]);
	});

	it('leads to its set: not itself, the other parts and what has a picture first, and only so many', async () => {
		const goes = (await readGoes(source, sampleItem('901'), 'en', { 'item|905': [{}] } as never))!;
		expect(goes.takers).toEqual([]);
		expect(goes.set).toMatchObject({ total: 14, name: { label: SET } });
		const ids = idsOf(goes.set!.things);
		expect(ids).toHaveLength(SHOWN);
		expect(ids.slice(0, 3)).toEqual(['905', '911', '902']);
		expect(ids).not.toContain('901');
	});
	const sampleItem = (id: string) => ({ id, classification: [{ kind: 'series', label: { state: 'resolved', label: SET } }] }) as unknown as WebItem;

	it('says nothing where nothing leads on', async () => {
		expect(await readGoes(source, { id: '2', classification: [] }, 'en', {})).toBeNull();
		// A set of its own that has no name for readers.
		expect(await readGoes(source, { id: '2', classification: [{ kind: 'series', label: { state: 'no_text', label: 999 } }] }, 'en', {})).toBeNull();
	});

	it.each(['en', 'ja'] as const)('%s: stands on the card, with a link to the list of all', async (locale) => {
		const s = MESSAGES[locale].screen;
		const { body } = await openPage(`/${locale}/items/901`, withSet);
		const set = part(body, 'part-set')!;
		expect(textOf(set)).toContain(s.sameSet);
		expect(elements(set, 'a').filter((a) => a.attributes['data-mention'] !== undefined)).toHaveLength(SHOWN);
		const all = elements(set, 'a').at(-1)!;
		expect(textOf(all)).toBe(s.seeAll(14));
		const { data } = await openPage(all.attributes.href!, withSet);
		expect(data.content).toMatchObject({ kind: 'search', total: 14 });
	});

	it('has no link to a list that would only add the thing itself', async () => {
		const few = changed((copy) => {
			addSet(copy);
			copy.entities = copy.entities.filter((e) => e.type !== 'item' || Number(e.id) < 905);
		});
		const set = part((await openPage('/en/items/901', few)).body, 'part-set')!;
		expect(elements(set, 'a').map((a) => a.attributes['data-mention'])).toEqual(['/en/card/902', '/en/card/903', '/en/card/904']);
	});

	it.each(['en', 'ja'] as const)('%s: from a dye to what takes it, and back out of the list', async (locale) => {
		const m = MESSAGES[locale];
		const { body } = await openPage(`/${locale}/items/1`);
		const takers = part(body, 'part-takers')!;
		expect(textOf(takers)).toContain(m.screen.takers);
		expect(textOf(takers)).toContain(m.item.kinds.furniture);
		expect(elements(takers, 'a').map((a) => a.attributes['data-mention'])).toEqual([`/${locale}/card/2`]);
		expect(part((await openPage(`/${locale}/items/2`)).body, 'part-takers')).toBeUndefined();

		const list = await openPage(`/${locale}/items?kind=furniture&dye=1`);
		expect(list.data.content).toMatchObject({ total: 1, ignored: false, conditions: { takes: '1' }, results: [{ ref: { id: '2' } }] });
		const name = textOf(elements(body, 'h1')[0]!);
		expect(textOf(list.body).replace(/\s+/g, ' ')).toContain(`${m.search.remove}: ${m.search.dye} – ${name.trim()}`);
		expect(elements(list.body, 'a').map((a) => a.attributes.href)).toContain(`/${locale}/items?kind=furniture`);
		// The form keeps it.
		expect(elements(list.body, 'option').some((o) => o.attributes.value === '1' && 'selected' in o.attributes)).toBe(true);
	});

	it.each(['price', 'rarity', 'name'])('the list of a dye can stand by %s', async (order) => {
		const { data } = await openPage(`/en/items?dye=1&order=${order}`, sampleReader);
		expect(data.content).toMatchObject({ total: 1, results: [{ ref: { id: '2' } }] });
	});
	it('what is no dye narrows nothing, and the page says so', async () => {
		for (const other of ['2', '77777']) expect((await openPage(`/en/items?dye=${other}`)).data.content).toMatchObject({ total: 2, ignored: true });
	});
});
