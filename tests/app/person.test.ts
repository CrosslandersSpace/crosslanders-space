/** The screen of a person: what each level of the friendship brings, and what is not known of it. */
import { describe, expect, it } from 'vitest';
import type { Gate } from '../../src/lib/contracts/openings.ts';
import type { Slot, WebCharacter, WebItem, WebProgression, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const words = (e: Element) => textOf(e).replace(/\s+/g, ' ').trim();
const has = (e: Element, name: string) => (e.attributes.class ?? '').split(' ').includes(name);
const to = (type: 'item' | 'quest', id: string) => ({ state: 'resolved', ref: { type, id } }) as const;
const gives = (id: string, value: number): Slot => ({ kind: 'target', target: to('item', id), conditional: false, tags: null, quantity: { state: 'given', value } });
/** Two friend quests of the person, one of them at level 2, and one more person. */
const friends = (second: Slot[] = [gives('1', 20), gives('2', 3)]) =>
	changed((copy: WebProjection) => {
		const like = copy.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '4')!;
		const quest = (id: string, rewards: Slot[]): WebQuest => ({ ...structuredClone(like), id, questKind: 'friendship_arc', errandGroup: null, rewards: [rewards] });
		copy.entities.push(quest('701', [gives('1', 10)]), quest('702', second));
		copy.texts.push(...['701', '702'].map((id) => ({ ref: { type: 'quest' as const, id }, part: null, field: 'name' as const, locale: 'en' as const, text: `Invented quest ${id}` })));
		copy.entities.find((e): e is WebProgression => e.type === 'progression' && e.id === '8')!.levels[1]!.quests.push(to('quest', '701'));
	});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const p = m.person;
	const open = async (reader?: Parameters<typeof openPage>[1]) => {
		const { body } = await openPage(`/${locale}/guide/people/3`, reader);
		const levels = elements(body, 'li').filter((e) => elements(e, 'strong').length === 1 && elements(e, 'dl').length === 1);
		return { body, levels, cell: (level: Element, kind: string) => elements(level, 'div').find((e) => has(e, kind)), always: elements(body, 'p').find((e) => has(e, 'always')) };
	};

	it('a level has what it gives, its quests and what it unlocks apart from each other', async () => {
		const { levels, cell } = await open(friends());
		expect(levels.map((l) => words(elements(l, 'strong')[0]!))).toEqual(['2']);
		const [two] = levels;
		expect(words(cell(two!, 'given')!)).toContain('×3');
		expect(words(cell(two!, 'quests')!)).toContain('Invented quest 701');
		expect(words(cell(two!, 'given')!)).not.toContain('Invented quest');
		expect(cell(two!, 'unlocks')).toBeDefined();
		expect(elements(cell(two!, 'quests')!, 'a').filter((a) => words(a) === 'Invented quest 701').map((a) => a.attributes.href)).toEqual([expect.stringMatching(/\/701$/)]);
	});
	it('a level without anything and a kind that no level has are left out', async () => {
		const { levels, cell, body } = await open(
			changed((copy) => {
				for (const e of copy.entities) if (e.type === 'progression') for (const l of e.levels) l.rewards = null;
			})
		);
		expect(levels.map((l) => words(elements(l, 'strong')[0]!))).toEqual(['2']);
		expect(cell(levels[0]!, 'given')).toBeUndefined();
		expect(elements(body, 'span').map(words)).not.toContain(p.given);
		expect(elements(body, 'span').map(words)).toContain(p.quests);
	});
	it('a friend quest without a known level stands below, and is never put at one', async () => {
		const { body, levels } = await open(friends());
		expect(elements(body, 'h2').map(words)).toContain(p.loose);
		for (const level of levels) expect(words(level)).not.toContain('Invented quest 702');
		const loose = elements(body, 'div').find((e) => has(e, 'loose'))!;
		expect(words(loose)).toContain('Invented quest 702');
		expect(words(loose)).not.toContain('Invented quest 701');
	});
	it('what every friend quest gives is said once, from the least to the most, and the rest stays with its quest', async () => {
		const { body, always } = await open(friends());
		expect(words(always!)).toMatch(new RegExp(`^${p.always}.*×10–20$`));
		const loose = words(elements(body, 'div').find((e) => has(e, 'loose'))!);
		expect(loose).toContain('×3');
		expect(loose).not.toContain('×20');
	});
	it('what only some of them give is not said of all', async () => {
		const { body, always } = await open(friends([gives('2', 3)]));
		expect(always).toBeUndefined();
		expect(words(elements(body, 'dl')[0]!)).toContain('×10');
	});
	it('an amount that stands twice in one quest is not added up', async () => {
		const { always } = await open(friends([gives('1', 5), gives('1', 5)]));
		expect(always).toBeUndefined();
	});
	it('what somebody loves and likes are tiles of their own', async () => {
		const { body } = await open();
		const rows = elements(body, 'div').filter((e) => has(e, 'gifts'));
		expect(rows.map((r) => words(elements(r, 'h2')[0]!))).toEqual([m.preference.favorite, m.preference.like]);
		// That one of them only meets a condition is said to who listens, on the tiles, and in the fold at the end.
		expect(rows.map((r) => elements(r, 'ul').map((ul) => ul.attributes.title))).toEqual([[undefined], [m.meetsCondition]]);
		expect(rows.map((r) => words(r).includes(m.meetsCondition))).toEqual([false, true]);
		expect(words(elements(body, 'details').find((e) => 'data-about' in e.attributes)!)).toContain(m.meetsCondition);
		expect(rows.map((r) => elements(r, 'a').map((a) => a.attributes.href))).toEqual([[`/${locale}/items/2`], [`/${locale}/items/1`]]);
	});
	it('what somebody loves is not said again to be liked', async () => {
		const { body } = await open(
			changed((copy) => {
				const person = copy.entities.find((e): e is WebCharacter => e.type === 'character' && e.id === '3')!;
				person.gifts!.find((g) => g.preference === 'like')!.candidates.push(to('item', '2'));
			})
		);
		const rows = elements(body, 'div').filter((e) => has(e, 'gifts'));
		expect(rows.map((r) => elements(r, 'a').map((a) => a.attributes.href))).toEqual([[`/${locale}/items/2`], [`/${locale}/items/1`]]);
	});
	it('a number of things in shops opens what the shop of this person sells, with its price, and says what is not known', async () => {
		const { body, levels, cell } = await open();
		const button = elements(cell(levels[0]!, 'buys')!, 'button')[0]!;
		const goods = elements(body, 'div').find((e) => e.attributes.id === button.attributes.popovertarget)!;
		expect('popover' in goods.attributes).toBe(true);
		expect(words(goods)).toContain(p.goodsNote);
		expect(elements(goods, 'li').length).toBeGreaterThan(0);
		expect(elements(goods, 'p').filter((e) => has(e, 'tile-foot')).length).toBeGreaterThan(0);
	});
	it('what levels unlock without a name or anything known is in no row, and is counted at the end', async () => {
		const { body, levels } = await open(
			changed((copy) => {
				const [two] = copy.entities.find((e): e is WebProgression => e.type === 'progression' && e.id === '8')!.levels.slice(1);
				Object.assign(two!, { rewards: null, quests: [], unlocks: [{ state: 'unresolved', feature: { name: { state: 'no_text', label: 999 }, opens: null, use: null } }] });
			})
		);
		expect(levels.map(words).join(' ')).not.toContain('999');
		expect(levels).toEqual([]);
		expect(words(elements(body, 'details').find((e) => 'data-about' in e.attributes)!)).toContain(m.openings.allUnnamed(1));
	});
	it('one thing for one price stands once among what a shop sells', async () => {
		const goodsOf = async (reader?: Parameters<typeof openPage>[1]) => elements(elements((await open(reader)).body, 'div').find((e) => has(e, 'goods'))!, 'li').length;
		const twice = changed((copy) => {
			for (const shop of copy.shops) if (shop.merchant.state === 'resolved' && shop.merchant.ref.id === '3') shop.stock.push(...structuredClone(shop.stock));
		});
		expect(await goodsOf(twice)).toBe(await goodsOf());
	});
	it('without a known shop the number is only a number', async () => {
		const { body, levels, cell } = await open(
			changed((copy) => {
				copy.shops = copy.shops.filter(({ merchant }) => merchant.state !== 'resolved' || merchant.ref.id !== '3');
			})
		);
		expect(words(cell(levels[0]!, 'buys')!)).not.toBe('');
		expect(elements(cell(levels[0]!, 'buys')!, 'button')).toEqual([]);
		expect(elements(body, 'div').some((e) => has(e, 'goods'))).toBe(false);
	});
	it('no row of a level is there without anything to read in it', async () => {
		const { levels } = await open(friends());
		for (const level of levels) for (const cell of elements(level, 'dd')) expect(words(cell)).not.toBe('');
	});
	it('a thing that asks for a level itself stands at that level, apart from what the level gives, and only if nothing else is asked', async () => {
		const at = { opener: { target: { state: 'resolved', ref: { type: 'progression', id: '8' } }, level: 2 }, state: 'candidate' } as const;
		const gated = (by: Gate['by'], more: Partial<Gate> = {}) =>
			changed((copy) => {
				const item = copy.entities.find((e): e is WebItem => e.type === 'item' && e.id === '1')!;
				item.openedBy = [{ state: 'candidate', value: { what: 'use', by, ...more }, reasons: [] }];
				for (const e of copy.entities) if (e.type === 'progression' && e.id === '8') Object.assign(e.levels[1]!, { rewards: null, unlocks: [] });
			});
		const shown = async (reader: ReturnType<typeof changed>) => {
			const { body, levels, cell } = await open(reader);
			const unlocks = levels[0] && cell(levels[0], 'unlocks');
			return { paths: unlocks ? elements(unlocks, 'a').map((l) => l.attributes.href) : [], given: levels[0] && cell(levels[0], 'given'), said: words(elements(body, 'details').find((e) => 'data-about' in e.attributes)!).includes(p.usable) };
		};
		expect(await shown(gated([at]))).toEqual({ paths: [`/${locale}/items/1`], given: undefined, said: true });
		const none = { paths: [], given: undefined, said: false };
		expect(await shown(gated([at, { ...at, opener: { ...at.opener, level: 1 } }]))).toEqual(none);
		expect(await shown(gated([at], { needs: { item: to('item', '2') } }))).toEqual(none);
	});
	it('leads to the questions about this person once, and promises no answer', async () => {
		const { body } = await open();
		const parts = elements(body, 'section').filter((e) => 'data-questions-about' in e.attributes);
		expect(parts).toHaveLength(1);
		expect(elements(parts[0]!, 'a').map((a) => [a.attributes.href, words(a)])).toEqual([[`/${locale}/community/questions?about=character:3`, m.talk.questions.aboutPerson]]);
	});
	it('the list of people begins with an open field for a name', async () => {
		const { body } = await openPage(`/${locale}/guide/people`);
		const field = elements(body, 'input').find((e) => e.attributes.id === 'filter-text')!;
		expect(field.attributes.placeholder).toBe(p.find);
		for (const fold of elements(body, 'details')) expect(elements(fold, 'input')).not.toContain(field);
	});
	it('the second tab says what is in it', async () => {
		const { body } = await open();
		const tabs = elements(body, 'a').filter((a) => 'data-tab' in a.attributes).map(words);
		expect(tabs).toEqual([p.tabs.levels, p.tabs.shop]);
	});
});
