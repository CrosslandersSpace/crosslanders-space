/** The page of an item in its order: nothing of the record is lost, and no doubt that the page has today. */
import { describe, expect, it } from 'vitest';
import { NAME_GAP } from '../../src/lib/contracts/name-gap.ts';
import type { WebItem } from '../../src/lib/contracts/web.ts';
import { factTitle, itemFacts, pieceText, type Fact, type FactKey, type ItemFactsPage, type Shown } from '../../src/lib/item-facts.ts';
import { cardWays, firstFacts, priceIn } from '../../src/lib/item-brief.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import type { PageContent } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { tileRowsIn, tilesOf } from '../../src/lib/server/read-model/tiles.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { disagreement, joined, recordOf, unsaid } from '../fixtures/item-facts.ts';
import { elements, tabOf, textOf, type Element } from '../fixtures/html.ts';
import { changed, longReader, openPage } from '../fixtures/pages.ts';

const isInDetails = (e: Element | null): boolean => e !== null && (e.attributes['data-tab-body'] === 'about' || isInDetails(e.parent));
type Reader = Parameters<typeof openPage>[1];
async function open(path: string, locale: 'en' | 'ja', reader?: Reader) {
	const { body, data } = await openPage(`/${locale}/${path}`, reader, undefined, noAssets);
	const content = (data as { content: PageContent }).content;
	if (content.kind !== 'entity' || content.entity.type !== 'item') throw new Error(`${path} is no item`);
	const page = pageContext(locale, MESSAGES[locale], content.texts);
	const item: Shown = content.entity;
	return { body, item, page, facts: itemFacts(item, page) };
}
const all = ({ first, second, folded }: ItemFactsPage) => [...first, ...second, ...folded];
const factOf = (facts: ItemFactsPage, key: FactKey) => all(facts).find((f) => f.key === key);
const lineOf = (facts: ItemFactsPage, fact: Fact | undefined) => {
	const line = facts.certainty.find((l) => l.id === fact?.mark?.line);
	return line && 'words' in line ? line.words : null;
};
const items = sample.entities.filter((e): e is WebItem => e.type === 'item' && !('nameWithheld' in e && e.nameWithheld));
const withItem = (id: string, change: (item: WebItem) => void) =>
	changed((copy) => {
		for (const e of copy.entities) if (e.type === 'item' && e.id === id) change(e);
	});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it.each(items.map((i) => i.id))('item %s: every field of the record is in one fact', async (id) => {
		const { item, facts } = await open(`items/${id}`, locale);
		expect(joined(all(facts))).toEqual(recordOf(item));
		expect(factOf(facts, 'other')).toBeUndefined();
	});
	it.each(items.map((i) => i.id))('item %s: the lines beside the name and the ways below them agree', async (id) => {
		const { body, item, facts } = await open(`items/${id}`, locale);
		expect(disagreement(facts, body, item.kind, m)).toBeNull();
	});
	it.each(items.map((i) => i.id))('item %s: every doubt is said among the details, and before them there is at most one word of it', async (id) => {
		const { body, facts } = await open(`items/${id}`, locale);
		expect(unsaid(body, facts)).toEqual([]);
		const before = elements(body, 'main')[0]!;
		const marks = elements(before)
			.filter((e) => /\b(claim|unknown|mark)\b/.test(e.attributes.class ?? '') && e.attributes['data-seen'] === undefined && !isInDetails(e))
			// What stands in place of a thing in a price or a condition: without it the line would say something else.
			.filter((e) => !(Object.values(m.gap).includes(textOf(e)) && textOf(e.parent!) !== textOf(e)))
			.map(textOf);
		expect(marks.filter((words) => ![m.about.perhaps, m.about.differs].includes(words))).toEqual([]);
	});
	it.each(items.map((i) => i.id))('item %s: each mark leads to a line about its fact, and no line is there twice', async (id) => {
		const { facts, page } = await open(`items/${id}`, locale);
		const ids = facts.certainty.map((l) => l.id);
		expect(new Set(ids).size).toBe(ids.length);
		const words = facts.certainty.flatMap((l) => ('words' in l ? [l.words] : []));
		expect(new Set(words).size).toBe(words.length);
		const keys = all(facts).map((f) => f.key);
		expect(new Set(keys).size).toBe(keys.length);
		for (const line of facts.certainty) for (const key of line.about) expect(keys).toContain(key);
		for (const fact of all(facts)) {
			if (fact.mark) expect(facts.certainty.find((l) => l.id === fact.mark!.line)?.about, fact.key).toContain(fact.key);
			if (fact.short.some((p) => p.kind === 'open')) expect(fact.mark, fact.key).not.toBeNull();
			expect(factTitle(fact.key, m), fact.key).toMatch(/\S/);
			for (const piece of fact.short) expect(pieceText(piece, page)).toMatch(/\S/);
		}
	});
	it('says in words that no way to get it is known, and marks it', async () => {
		const { facts, page } = await open('items/2', locale, withItem('2', (i) => { i.acquisition = []; delete i.moreSources; delete i.systems; }));
		const none = factOf(facts, 'way-none');
		expect(facts.first).toContain(none);
		expect(none!.short.map((p) => pieceText(p, page))).toEqual([m.unknown]);
		expect(none!.mark?.state).toBe('not_observed');
		expect(lineOf(facts, none)).toContain(m.acquisition);
	});
	it('marks a value that is a candidate, and none that was simply read', async () => {
		const size = (state: 'candidate' | 'confirmed_source') =>
			open('items/2', locale, withItem('2', (i) => {
				delete i.seenInGame;
				i.systems = { footprint: { state, reasons: [], value: { axisBasis: 'checked_in_game', sizes: [{ depth: 1, width: 2, height: 3, settings: 1 }] } } };
			})).then(({ facts }) => ({ facts, fact: factOf(facts, 'system-footprint')! }));
		const candidate = await size('candidate');
		expect(candidate.fact.short).toEqual([{ kind: 'cells', depth: 1, width: 2, height: 3 }]);
		expect(candidate.facts.first).toContain(candidate.fact);
		expect(lineOf(candidate.facts, candidate.fact)).toBe(m.systems.state.candidate);
		expect((await size('confirmed_source')).fact.mark).toBeNull();
	});
	it('does not show as unknown what does not apply', async () => {
		const { facts } = await open('items/2', locale, withItem('2', (i) => { delete i.seenInGame; i.systems = { footprint: { state: 'not_applicable', reasons: [], value: null } }; }));
		const size = factOf(facts, 'system-footprint')!;
		expect(facts.folded).toContain(size);
		expect([size.short, size.mark]).toEqual([[], null]);
		expect(facts.certainty.find((l) => l.about.includes(size.key))).toMatchObject({ words: m.systems.state.not_applicable });
	});
	it('says what a gap in the name means', async () => {
		const { facts } = await open('items/2', locale, changed((copy) => {
			for (const t of copy.texts) if (t.ref.type === 'item' && t.ref.id === '2' && t.field === 'name') t.text = `Box ${NAME_GAP[t.locale]}`;
		}));
		expect(facts.certainty).toContainEqual(expect.objectContaining({ about: [], words: m.systems.template }));
	});
	it('names the offers that say where before the others', async () => {
		const offer = { method: 'buy', viaKind: 'not_given', via: { state: 'not_given' }, match: 'item', level: null, quantity: { state: 'given', value: 1 }, costs: null } as const;
		const { facts } = await open('items/2', locale, withItem('2', (i) => { i.acquisition = [offer, { ...offer, viaKind: 'merchant', via: { state: 'resolved', ref: { type: 'character', id: '3' } } }]; }));
		expect(factOf(facts, 'way-buy')!.short).toMatchObject([{ offer: { via: { state: 'resolved' } } }, { offer: { via: { state: 'not_given' } } }]);
	});
	it('shows the strongest doubt of several', async () => {
		const { facts } = await open('items/2', locale, withItem('2', (i) => {
			i.tradeMarks = [
				{ settings: 1, claim: { state: 'candidate', reasons: ['name_of_tag_only'], value: ['tradable'] } },
				{ settings: 1, claim: { state: 'candidate', reasons: ['name_of_tag_only'], value: ['not_tradable'] } }
			];
		}));
		expect(factOf(facts, 'trade')!.mark?.state).toBe('conflict');
		expect(lineOf(facts, factOf(facts, 'trade'))).toBe(m.recorded.tradeDiffers);
	});
});

it('counts what the short form does not show, also of other pages of a list', async () => {
	const { facts, item } = await open('items/1000', 'en', longReader());
	const group = item.uses[0]!;
	const fact = factOf(facts, `use-${group.kind}`)!;
	expect(group.total).toBeGreaterThan(group.rows.length);
	expect(fact.count).toBe(group.total);
	// They are all the same entry.
	expect(fact.short).toHaveLength(2);
	expect(fact.short[1]).toEqual({ kind: 'more', count: group.total - group.rows.length });
});
it('has what a material is for before its other facts, and what furniture is for behind them', async () => {
	const order = async (resource: boolean) => {
		const { facts } = await open('items/2', 'en', withItem('2', (i) => {
			i.classification = [];
			i.uses = [{ use: 'craft', match: 'item', target: { state: 'resolved', ref: { type: 'item', id: '1' } }, merchant: { state: 'not_given' }, quantity: { state: 'given', value: 2 }, purchaseQuantity: { state: 'not_given' }, preference: 'not_given' }];
			i.systems = resource
				? { resource: [{ settings: 1, classes: { state: 'confirmed_source', reasons: [], value: [] }, season: null, rarity: null }] }
				: { placement: { state: 'confirmed_source', reasons: [], value: [{ tags: [], surface: 'wall', surfaceState: 'read_in_client', surfaceByTag: [], settings: 1 }] } };
		}));
		return facts.second.map((f) => f.key);
	};
	expect((await order(true)).slice(0, 2)).toEqual(['use-craft', 'system-resource']);
	expect((await order(false)).slice(0, 2)).toEqual(['system-placement', 'use-craft']);
});
it('says of a dye for a surface which one that is, and its own tags only in the tab', async () => {
	const named = sample.entities.flatMap((e) => (e.type === 'item' && e.id === '2' ? e.classification.map((c) => c.label) : []));
	const see = async (surface: boolean) => {
		const { facts } = await open('items/2', 'en', withItem('2', (i) => {
			i.kind = 'dye';
			i.uses = [];
			i.systems = {
				dye: [{ settings: 1, first: null, dyeing: { state: 'confirmed_source', reasons: [], value: { accepts: [], accent: [], parts: [], dye: named } } }],
				...(surface && { placement: { state: 'confirmed_source', reasons: [], value: [{ tags: [], surface: 'wall', surfaceState: 'read_in_client', surfaceByTag: [], settings: 1 }] } })
			};
		}));
		expect(factOf(facts, 'system-dye')!.short.length).toBeGreaterThan(0);
		return firstFacts(facts, 'dye', MESSAGES.en).filter((l) => l.key === 'place').flatMap((l) => l.pieces);
	};
	expect(await see(true)).toEqual([{ kind: 'surface', surface: 'wall' }]);
	expect(await see(false)).toEqual([]);
});
it('gives a field that it does not know a fact of its own', async () => {
	const { item, page } = await open('items/2', 'en');
	const facts = itemFacts({ ...item, somethingNew: [1] } as Shown, page);
	expect(factOf(facts, 'other')!.long).toEqual({ somethingNew: [1] });
});
it('puts no price on a tile where no shop is known to sell anything of the kind', () => {
	const copy = structuredClone(sample);
	const thing = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
	const price = (more: object) => {
		thing.kind = 'furniture';
		thing.acquisition = [{ method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: { state: 'not_given' }, costs: [{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '1' } }, conditional: false, tags: null, quantity: { state: 'given', value: 37 } }], anyShop: true, ...more }];
		return tilesOf(tileRowsIn(copy.entities, copy)).of.get('2')!.price?.costs[0]?.amount ?? null;
	};
	expect([price({}), price({ noShopOfKind: true })]).toEqual([37, null]);
});
it('says no price that no shop is known to ask, above or below, and among the doubts that the files have one', async () => {
	const m = MESSAGES.en;
	const see = async (kind: WebItem['kind'], shops: number, ofKind: Pick<WebItem['acquisition'][number], 'noShopOfKind'> = {}) => {
		const offer = (more: Partial<WebItem['acquisition'][number]>): WebItem['acquisition'][number] => ({
			method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: { state: 'not_given' },
			costs: [{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '1' } }, conditional: false, tags: null, quantity: { state: 'given', value: 37 } }], ...more
		});
		const change = (i: WebItem) => {
			i.kind = kind!;
			i.purchaseCondition = [{ state: 'unknown', value: null, reasons: ['no_condition_field_in_purchase_options'] }];
			i.acquisition = [offer({ anyShop: true, shopReason: 'stock_sent_by_server', ...ofKind }), ...(shops > 0 ? [offer({ via: { state: 'resolved', ref: { type: 'character', id: '3' } } })] : [])];
		};
		const { facts, body } = await open('items/2', 'en', withItem('2', change));
		const copy = structuredClone(sample);
		change(copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!);
		return {
			foot: priceIn(firstFacts(facts, kind, m), m) !== null,
			card: cardWays(facts, kind, m).some((l) => l.key === 'way-buy'),
			tile: tilesOf(tileRowsIn(copy.entities, copy)).of.get('2')!.price?.costs.length ?? 0,
			page: textOf(body).includes('37'),
			listed: elements(body, 'h3').some((e) => e.attributes.id === 'get-buy'),
			doubt: textOf(body).includes(m.item.standIn),
			agrees: disagreement(facts, body, kind, m),
			filter: (await createMemorySource(copy).search.find({ text: '', types: ['item'], categories: [], method: 'buy', locale: 'en', offset: 0, limit: 50 })).hits.some((h) => h.ref.id === '2'),
			unknownShop: textOf(tabOf(body, 'get') ?? body).includes(m.item.shopOpen),
			left: factOf(facts, 'other') !== undefined
		};
	};
	const nowhere = { foot: false, card: false, tile: 0, page: false, listed: false, doubt: true, agrees: null, filter: false, unknownShop: false, left: false };
	expect(await see('quest', 0)).toEqual(nowhere);
	expect(await see('clothes', 0, { noShopOfKind: true })).toEqual(nowhere);
	const bought = { foot: true, card: true, tile: 1, page: true, listed: true, agrees: null, filter: true, unknownShop: false, left: false };
	expect(await see('quest', 1)).toEqual({ ...bought, doubt: true });
	// Things of its kind are sold, and nobody knows where this one is.
	expect(await see('clothes', 0)).toEqual({ ...bought, unknownShop: true, doubt: false });
});
it.each([
	[['Common', 'Uncommon', 'Rare', 'Epic', 'Large'], ['Common – Epic', 'Large']],
	[['Common', 'Rare', 'Epic'], ['Common', 'Rare', 'Epic']],
	[['Common', 'Uncommon'], ['Common', 'Uncommon']]
])('the grades %j are said as %j', async (grades, said) => {
	const reader = changed((copy) => {
		copy.labels.push(...grades.map((text, i) => ({ label: 900 + i, locale: 'en' as const, text })));
		const item = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '2')!;
		item.classification = grades.map((_, i) => ({ kind: 'rarity', label: { state: 'resolved', label: 900 + i } }));
	});
	const { body } = await open('items/2', 'en', reader);
	const top = elements(body, 'ul').find((u) => elements(u).some((e) => e.attributes.title === MESSAGES.en.search.kinds.rarity))!;
	expect(elements(top, 'li').map((li) => textOf(li).trim())).toEqual(said);
});
