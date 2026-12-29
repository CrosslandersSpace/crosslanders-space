import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { given, NONE, world } from '../fixtures/guide.ts';
import { cards, follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { elements, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const people = async (query: string) => {
	// Those with a friendship are a list of their own above the others.
	const lists = elements(await openMain(`/en/guide/people?${query}`), 'ul').filter((u) => (u.attributes.class ?? '').split(' ').includes('people'));
	return lists.flatMap((u) => elements(u, 'a').map(textOf));
};

describe('G05 people and gifts', () => {
	it('finds a person by name in any language and by what is known about them', async () => {
		// The last one has no name in any language.
		expect(await people('')).toEqual(['Olda', 'Birk', 'Merla', m.nameless]);
		expect(await people('q=オルダ')).toEqual(['Olda']);
		expect(await people('kind=role:gifts')).toEqual(['Olda']);
		expect(await people('kind=role:quests')).toEqual(['Birk']);
		expect(await people('kind=role:shop')).toEqual(['Merla']);
	});
	it('goes from an item to the people who like it, and keeps what they do not like apart', async () => {
		expect(await people('q=lamp&by=liked')).toEqual(['Olda']);
		expect(await people('q=clay&by=liked')).toEqual([]);
		expect(await people('q=clay&by=disliked')).toEqual(['Olda']);
	});
	it('lists the people without a name that are left, by their number', async () => {
		const nameless = { ...world, texts: world.texts.filter((t) => t.ref.id !== '301') };
		const list = await openMain('/en/guide/people?kind=role:gifts', nameless);
		expect(follow(list, m.nameless)).toMatch(/^\/en\/guide\/people\/301\?from=/);
	});

	it('G05-T: what a condition allows is a list of possibilities, apart from the gifts that are named', async () => {
		expect(await people('q=reed&by=liked')).toEqual([]);
		expect(await people('q=reed&by=liked_condition')).toEqual(['Olda']);
		const page = await openMain('/en/guide/people/301');
		// The tiles beside the person show some of it again: see person.test.ts.
		const all = words(elements(page, 'section').find((e) => e.attributes.id === 'tab-about')!);
		const [favorite, likes, dislikes] = [m.preference.favorite, m.preference.like, m.preference.dislike].map((h) => all.lastIndexOf(h));
		expect(all.slice(favorite, likes)).toContain('Round lamp');
		expect(all.slice(favorite, likes)).not.toContain(m.meetsCondition);
		// The condition, the words for a possibility, and only then what meets it.
		expect(all.slice(likes, dislikes)).toMatch(new RegExp(`Grasses.*${m.meetsCondition}.*Marsh reed`));
		expect(all.slice(dislikes)).toMatch(new RegExp(`Red clay.*${m.meetsCondition}.*Long bench`));
	});
	it('G05-T: without the points of a gift there is no number of days and no limit for a day', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const all = words(await openMain(`/${locale}/guide/people/301`));
			expect(all).toContain(MESSAGES[locale].giftAcceptNote);
			expect(all).toContain(MESSAGES[locale].pointsNote);
			expect(all).not.toMatch(PROMISES);
		}
	});
	it('G05-T: points up to a level are added only while every level before it states its own', async () => {
		const levels = async (points: (number | null)[]) => {
			const entities = world.entities.map((e) =>
				e.type === 'progression' ? { ...e, levels: points.map((p, i) => ({ level: i + 1, points: p === null ? NONE : given(p), rewards: null, unlocks: [], quests: [] })) } : e
			);
			return elements(await openMain('/en/guide/people/301', { ...world, entities }), 'li').map(textOf).filter((t) => t.startsWith(`${m.level} `));
		};
		expect((await levels([10, 25])).map((t) => t.includes(m.pointsUpTo('35')))).toEqual([false, true]);
		const gap = await levels([10, null, 5]);
		expect(gap[1]).toContain(m.gap.unknown);
		expect(gap[2]).not.toContain(m.pointsUpTo('15'));
		expect(gap[2]).toContain(m.pointsUpToUnknown);
		// No level has a sum: that is said once above them, and still said.
		const none = await levels([null, 5, 5]);
		expect(none.some((t) => t.includes(m.pointsUpToUnknown))).toBe(false);
		const entities = world.entities.map((e) =>
			e.type === 'progression' ? { ...e, levels: [NONE, given(5), given(5)].map((points, i) => ({ level: i + 1, points, rewards: null, unlocks: [], quests: [] })) } : e
		);
		expect(words(await openMain('/en/guide/people/301', { ...world, entities }))).toContain(m.pointsNoSum);
	});
	it('G05-T: there is nothing to enter about a friendship of one’s own', async () => {
		expect(elements(await openMain('/en/guide/people/301'), 'form', 'input', 'button')).toEqual([]);
	});

	it('leads to gifts, rewards and quests, and from each of them back to the person', async () => {
		const list = '/en/guide/people?kind=role%3Agifts';
		const person = await openMain(follow(await openMain(list), 'Olda'));
		for (const path of ['/en/items/103', '/en/items/101', '/en/items/104', '/en/guide/quests/501']) expect(hrefs(person)).toContain(path);
		expect(follow(person, m.filter.back('People and gifts'))).toBe(list);
		expect(hrefs(await openMain('/en/guide/quests/501'))).toContain('/en/guide/people/302');
		expect(hrefs(await openMain('/en/guide/people/302'))).toContain('/en/guide/quests/501');
	});
	it('leads from a merchant to the offers', async () => {
		const merchant = await openMain('/en/guide/people/303');
		const offers = follow(merchant, m.offers(2));
		expect([...cards(await openMain(offers.split('#')[0]!), 'h2').keys()]).toContain('Merla');
	});
});
