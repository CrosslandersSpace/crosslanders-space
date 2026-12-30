/** Where somebody or something is: on cards, on their own pages, at the landmark, and asked for in the search. */
import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { askedWhere, SHOP_WORDS, WHERE } from '../../src/lib/where-words.ts';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import { MESSAGES } from '../../src/lib/messages.ts';
import { NO_ASSETS } from '../../src/lib/contracts/assets.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import * as cardRoute from '../../src/routes/[locale]/card/[id]/+page.server.ts';
import CardPage from '../../src/routes/[locale]/card/[id]/+page@.svelte';
import { elements, readHtml, tabOf, textOf, type Element } from '../fixtures/html.ts';
import { sampleReader } from '../../src/lib/server/read-model/reader.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const cardOf = async (id: string, data = sampleReader) => {
	const params = { locale: 'en', id };
	const loaded = await (cardRoute.load as (event: unknown) => unknown)({ params, locals: { data, assets: noAssets } });
	return readHtml(render(CardPage as unknown as Component, { props: { data: loaded, params } }).body);
};
const lineIn = (root: Element) => elements(root, 'div').find((d) => d.attributes['data-where'] !== undefined);
const linksIn = (root: Element) => elements(root, 'a').map((a) => a.attributes.href?.replace(/\?.*/, ''));
const answerIn = (root: Element) => elements(root, 'div').find((d) => d.attributes['data-answer'] !== undefined);

describe('the line that says where', () => {
	it('is the first one on the page of a person, leads to the landmark, and what it rests on is said at the end', async () => {
		const { body } = await openPage('/en/guide/people/3');
		const line = lineIn(body)!;
		expect(textOf(line)).toMatch(/^Where Sample village ?・ ?Sample Mill$/);
		expect(linksIn(line)).toEqual(['/en/guide/explore/15']);
		expect(textOf(line)).not.toContain(WHERE.en.basis);
		expect(textOf(body)).toContain(WHERE.en.basis);
	});
	it('is the first one on the small card and among the ways to a thing; a place that is made anew says so and nothing more exact', async () => {
		const card = await cardOf('1');
		// Before the ways to it.
		expect(elements(card, 'div', 'dl').findIndex((e) => e.attributes['data-where'] !== undefined)).toBeLessThan(elements(card, 'div', 'dl').findIndex((e) => elements(e, 'dt').length > 0 && e.attributes['data-where'] === undefined));
		for (const words of ['Sample wilds', WHERE.en.changes]) expect(textOf(lineIn(card)!)).toContain(words);
		expect(linksIn(lineIn(card)!)).toEqual(['/en/guide/explore/15']);
		const own = await openPage('/en/items/1');
		// Above the tabs, so that it is in sight.
		expect(lineIn(own.body)).toBeDefined();
		expect(lineIn(tabOf(own.body, 'get')!)).toBeUndefined();
		expect(textOf(own.body)).toContain(WHERE.en.basis);
	});
	it('is not there where no map has it', async () => {
		for (const none of [null, undefined, []]) {
			const nowhere = changed((copy) => {
				for (const e of copy.entities) if ('stands' in e) Object.assign(e, { stands: none });
			});
			expect(lineIn(await cardOf('1', nowhere))).toBeUndefined();
			for (const path of ['/en/guide/people/3', '/en/items/1', '/en/guide/explore/15']) {
				const { body } = await openPage(path, nowhere);
				expect(lineIn(body), path).toBeUndefined();
				expect(textOf(body), path).not.toContain(WHERE.en.basis);
			}
		}
	});
	it('names a landmark without a name not at all', async () => {
		const nameless = changed((copy) => {
			copy.texts = copy.texts.filter((t) => t.ref.type !== 'landmark');
		});
		expect(textOf(lineIn((await openPage('/en/guide/people/3', nameless)).body)!)).toBe('Where Sample village');
	});
});

it('a landmark says where it is, and shows who and what is there', async () => {
	const placed = changed((copy) => {
		for (const e of copy.entities) if (e.type === 'landmark' && e.id === '15') e.stands = copy.entities.flatMap((o) => (o.type === 'character' && o.id === '3' ? (o.stands ?? []) : [])).map((s) => ({ ...s, at: [] }));
	});
	const { body } = await openPage('/en/guide/explore/15', placed);
	// It is not said to be open at the same time.
	expect(textOf(body)).not.toContain(MESSAGES.en.guidance.location);
	expect(textOf((await openPage('/en/guide/explore/15')).body)).toContain(MESSAGES.en.guidance.location);
	expect(textOf(lineIn(body)!)).toBe('Where Sample village');
	const heading = elements(body, 'h2').find((h) => textOf(h) === WHERE.en.here);
	expect(heading).toBeDefined();
	for (const own of ['/en/guide/people/3', '/en/items/1']) expect(linksIn(body)).toContain(own);
	// The face of a person, and the picture of a thing.
	const picture = (type: 'character' | 'item', id: string) => ({ about: { type, id }, use: 'picture' as const, file: id.padStart(64, '0'), media: 'image/webp' as const, bytes: 1, width: 128, height: 128 });
	const assets = { ...noAssets, index: async () => ({ ...NO_ASSETS, pictures: { 'character|3': [picture('character', '3')], 'item|1': [picture('item', '1')] } }) };
	const seen = await openPage('/en/guide/explore/15', placed, undefined, assets);
	for (const own of ['/en/guide/people/3', '/en/items/1']) expect(elements(elements(seen.body, 'a').find((a) => a.attributes.href?.startsWith(own))!, 'img'), own).toHaveLength(1);
});

describe('the search', () => {
	it('knows who asks where something is, in every language, and does not touch a name', () => {
		for (const [text, name] of [
			['ラース どこ', 'ラース'], ['ラースはどこにいる？', 'ラース'], ['鍛冶場の場所', '鍛冶場'], ['where is the Forge?', 'Forge'], ['forge location', 'forge'], ['Wo ist der Amboss', 'Amboss'], ['où est la forge ?', 'forge'], ['¿dónde está Lars?', 'Lars'], ['dónde está Lars', 'Lars'],
			['dov’è Lars', 'Lars'], ['라스 어디', '라스'], ['gdzie jest Lars', 'Lars'], ['onde fica a forja', 'forja'], ['Lars nerede', 'Lars'], ['拉斯在哪里', '拉斯'], ['拉斯的位置', '拉斯'], ['Sample Lantern', null], ['どこ', null], ['Whereabouts', null]
		] as const)
			expect(askedWhere(text), text).toBe(name);
	});
	it('answers with the person or the thing, and the line stands in the answer', async () => {
		for (const [q, of] of [['where is Sample Neighbour', 'character'], ['Sample Reed location', 'item'], ['サンプルの葦 どこ', 'item']] as const) {
			const answer = answerIn((await openPage(`/en/search?q=${encodeURIComponent(q)}`)).body);
			expect(answer?.attributes['data-answer'], q).toBe(of);
			expect(lineIn(answer!), q).toBeDefined();
		}
	});
	it('answers a shop by what it sells with who mostly sells that and stands somewhere, and else with nobody', async () => {
		const selling = (kind: 'clothes' | 'food', stands = true) => changed((copy) => {
			const offer = { method: 'buy', viaKind: 'merchant', via: { state: 'resolved', ref: { type: 'character', id: '3' } }, match: 'direct', level: null, quantity: { state: 'not_given' }, costs: [] };
			for (const e of copy.entities) {
				if (e.type === 'item') Object.assign(e, { kind: e.id === '1' ? kind : 'food', acquisition: e.id === '1' ? [offer] : [] });
				if (e.type === 'character' && !stands) e.stands = null;
			}
		});
		for (const q of ['tailor', 'where is the tailor', 'Clothes Shop']) {
			const answer = answerIn((await openPage(`/en/search?q=${encodeURIComponent(q)}`, selling('clothes'))).body)!;
			expect(answer?.attributes['data-answer'], q).toBe('shops');
			expect(linksIn(answer), q).toEqual(['/en/guide/people/3', '/en/guide/explore/15']);
		}
		expect(answerIn((await openPage('/ja/search?q=%E8%A1%A3%E6%96%99%E5%93%81%20%E5%BA%97', selling('clothes'))).body)?.attributes['data-answer']).toBe('shops');
		for (const none of [selling('food'), selling('clothes', false)]) expect(answerIn((await openPage('/en/search?q=tailor', none)).body)).toBeUndefined();
	});
	it('has the words of the place in every language, and of the shops too', () => {
		for (const locale of LOCALES) {
			for (const word of Object.values(WHERE[locale])) expect(word.trim(), locale).not.toBe('');
			if (locale !== 'es-ES') for (const words of Object.values(SHOP_WORDS)) expect(words[locale], locale).toBeTruthy();
		}
	});
});
