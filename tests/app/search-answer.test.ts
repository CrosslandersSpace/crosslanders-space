import { expect, it } from 'vitest';
import { NO_ASSETS } from '../../src/lib/contracts/assets.ts';
import { noAssets, type AssetSource } from '../../src/lib/server/assets/source.ts';
import { changed, openPage } from '../fixtures/pages.ts';
import { picturedFirst } from '../../src/lib/result-groups.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const answerIn = async (q: string, ...more: Parameters<typeof openPage> extends [string, ...infer R] ? R : never) => {
	const { body } = await openPage(`/en/search?q=${encodeURIComponent(q)}`, ...more);
	const answer = elements(body, 'div').find((d) => d.attributes['data-answer'] !== undefined);
	return { answer, of: answer?.attributes['data-answer'], linked: elements(body, 'ul').flatMap((u) => elements(u, 'a')).map((a) => a.attributes['data-mention']) };
};

it('says at first place what a whole name means, however it is written, and not a second time below', async () => {
	for (const q of ['Sample Lantern', 'SAMPLE  lantern', 'サンプルの灯り']) {
		const { answer, of, linked } = await answerIn(q);
		expect(of, q).toBe('item');
		expect(textOf(elements(answer!, 'h2')[0]!), q).toContain('Sample Lantern');
		expect(elements(answer!, 'dd').length, q).toBeGreaterThan(0);
		expect(linked, q).not.toContain('/en/card/2');
	}
	const person = await answerIn('Sample Neighbour');
	expect(person.of).toBe('character');
	expect(elements(person.answer!, 'a').some((a) => a.attributes.href?.startsWith('/en/guide/people/3'))).toBe(true);
});

it('gives no answer to a part of a name, on a later page, or if two things have the name', async () => {
	expect((await answerIn('sample')).of).toBeUndefined();
	const twins = changed((copy) => {
		for (const t of copy.texts) if (t.ref.type === 'item' && t.ref.id === '1' && t.field === 'name' && t.locale === 'en') t.text = 'Sample Lantern';
	});
	expect((await answerIn('Sample Lantern', twins)).of).toBeUndefined();
});

it('gives none of a thing of which nothing can be said yet: neither a picture nor a way to get it', async () => {
	const bare = changed((copy) => {
		const item = copy.entities.find((e) => e.type === 'item' && e.id === '2')!;
		if (item.type === 'item') item.acquisition = [];
	});
	const { of, linked } = await answerIn('Sample Lantern', bare);
	expect(of).toBeUndefined();
	expect(linked).toContain('/en/card/2');
	// A price for any shop, when no shop has things of its kind, is no way either.
	const standIn = changed((copy) => {
		for (const e of copy.entities) if (e.type === 'item' && e.id === '2') e.acquisition = [{ method: 'buy', viaKind: 'merchant', via: { state: 'not_given' }, match: 'not_given', level: null, quantity: { state: 'not_given' }, costs: [], anyShop: true, noShopOfKind: true }];
	});
	expect((await answerIn('Sample Lantern', standIn)).of).toBeUndefined();
});

it('of two people with one name it is the only one with a portrait, and the other is in one fold below it, not among the results as somebody else', async () => {
	const twins = changed((copy) => {
		const person = copy.entities.find((e) => e.type === 'character' && e.id === '3')!;
		copy.entities.push({ ...person, id: '903' } as typeof person);
		copy.texts.push(...copy.texts.filter((t) => t.ref.type === 'character' && t.ref.id === '3' && t.field === 'name').map((t) => ({ ...t, ref: { ...t.ref, id: '903' } })));
	});
	const portrait = (id: string) => ({ about: { type: 'character' as const, id }, use: 'picture' as const, file: id.padStart(64, '0'), media: 'image/webp' as const, bytes: 1, width: 256, height: 256 });
	const assets = (...ids: string[]): AssetSource => ({ ...noAssets, index: async () => ({ ...NO_ASSETS, pictures: Object.fromEntries(ids.map((id) => [`character|${id}`, [portrait(id)]])) }) });
	const { answer, of } = await answerIn('Sample Neighbour', twins, undefined, assets('903'));
	expect(of).toBe('character');
	expect(elements(answer!, 'a').some((a) => a.attributes.href?.startsWith('/en/guide/people/903'))).toBe(true);
	const { body } = await openPage('/en/search?q=Sample+Neighbour', twins, undefined, assets('903'));
	const others = elements(body, 'ul').filter((u) => u.attributes['aria-labelledby'] === 'found-character').flatMap((u) => elements(u, 'a')).map((a) => a.attributes.href!);
	expect(others.some((h) => h.startsWith('/en/guide/people/3'))).toBe(false);
	const [fold] = elements(answer!, 'details');
	expect(textOf(elements(fold!, 'summary')[0]!)).toBe(MESSAGES.en.lore.sameName(1));
	expect(elements(fold!, 'a').some((a) => a.attributes.href?.startsWith('/en/guide/people/3'))).toBe(true);
	// Without a namesake there is none.
	expect(elements((await answerIn('Sample Neighbour')).answer!, 'details')).toEqual([]);
	expect(others.some((h) => h.startsWith('/en/guide/people/903'))).toBe(false);
	for (const both of [assets('3', '903'), assets()]) expect((await answerIn('Sample Neighbour', twins, undefined, both)).of).toBeUndefined();
});

it('puts what has a picture first, and people without a portrait behind the items if the word is answered already', () => {
	const seen = (row: string) => row.endsWith('*');
	const groups = [
		{ group: 'character' as const, all: ['p1', 'p2'] },
		{ group: 'item' as const, all: ['a', 'b*', 'c', 'd*'] },
		{ group: 'quest' as const, all: ['q'] }
	];
	const order = (answered: boolean, all: typeof groups | { group: 'character' | 'quest'; all: string[] }[] = groups) => picturedFirst<string>(all, seen, answered).map((g) => [g.group, ...g.all].join(' '));
	expect(order(true)).toEqual(['item b* d* a c', 'character p1 p2', 'quest q']);
	expect(order(false)).toEqual(['character p1 p2', 'item b* d* a c', 'quest q']);
	expect(order(true, [{ group: 'character', all: ['p1', 'p2*'] }, groups[1]!, groups[2]!] as typeof groups)[0]).toBe('character p2* p1');
	expect(order(true, [{ group: 'character', all: ['p'] }, { group: 'quest', all: ['q'] }])).toEqual(['character p', 'quest q']);
});
