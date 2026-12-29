/** Sources, uses and stations that no other list has, on the pages. */
import { describe, expect, it } from 'vitest';
import type { WebItem, WebRecipe } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { beforeDetails, elements, foldOf, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const main = async (path: string, reader?: Parameters<typeof openPage>[1]) => {
	const { body } = await openPage(path, reader);
	const words = (e: Parameters<typeof textOf>[0]) => textOf(e).replace(/\s+/g, ' ').trim();
	return {
		text: textOf(body).replace(/\s+/g, ' '),
		hrefs: elements(body, 'a').map((a) => a.attributes.href),
		lines: elements(body, 'p', 'li').map(words),
		headings: elements(body, 'h2', 'h3').map(words),
		fold: foldOf(body)
	};
};
type Copy = { entities: { type: string; id: string }[] };
const item = (copy: Copy, id = '1') => copy.entities.find((e) => e.type === 'item' && e.id === id) as WebItem;
const recipe = (copy: Copy) => copy.entities.find((e) => e.type === 'recipe') as WebRecipe;
const to = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } }) as const;

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const l = m.itemLinks;
	const { reason, state } = m.systems;
	const link = `/${locale}/items/1`;
	it('an item has its sources and uses by kind, each with what it is', async () => {
		const { text, lines, headings, fold } = await main(link);
		expect(headings).toEqual(expect.arrayContaining([m.acquisition, m.uses, l.kind.acquire_recycle]));
		expect(lines).toContain(l.entries.acquire_recycle(40));
		expect(lines).toContain([state.candidate, reason.shop_section_does_not_say_it_is_sold].join(m.systems.space));
		expect(lines).toContain([state.candidate, reason.link_meaning_only_from_pattern].join(m.systems.space));
		expect(lines.find((x) => x.includes(l.oneKind(6)))).toBeDefined();
		expect(lines.find((x) => x.startsWith(`${l.colours.accent}:`))).toContain(l.entries.dyes(25));
		// Of what nothing is known but its number there is no line, only a word at the end.
		expect(headings).not.toContain(l.kind.needed_by);
		expect(fold).toContain(`${m.gap.unresolved} ${m.sameEntries(4)}`);
		expect(text).toContain(m.item.gets('×3'));
	});
	it('conditions without a name share one line, and several settings are said', async () => {
		const tag = (label: number) => [{ role: 'any' as const, state: 'no_text' as const, label }];
		const dyes = changed((copy) => {
			const link = (label: number, entries: number) => ({ kind: 'dyes' as const, entries, tags: tag(label), byCondition: true as const, colours: 'part' as const });
			item(copy).moreUses = [
				{ state: 'confirmed_source', value: [link(1, 2), link(2, 89)], reasons: [] },
				{ state: 'confirmed_source', value: [link(3, 7)], reasons: [] }
			];
		});
		const { lines, text } = await main(link, dyes);
		expect(lines).toContain(`${l.colours.part}: ${l.nameless(3, '89 / 7 / 2')}`);
		expect(text).toContain(l.severalSettings);
	});
	it('a long list shows ten and counts the rest', async () => {
		const many = changed((copy) => {
			const ids = Array.from({ length: 13 }, (_, i) => String(3000 + i));
			const base = item(copy);
			copy.entities.push(...ids.map((id) => ({ ...base, id, moreSources: null, moreUses: null })));
			base.moreUses = [{ state: 'confirmed_source', value: ids.map((id) => ({ kind: 'unlocks', target: to(id) })), reasons: [] }];
		});
		const { text, headings } = await main(link, many);
		expect(headings).toContain(`${l.kind.unlocks} (13)`);
		expect(text).toContain(m.more(3));
	});
	it('an item that unlocks its own color says so, without a link or a number', async () => {
		const own = changed((copy) => {
			item(copy).moreUses = [{ state: 'confirmed_source', value: [{ kind: 'own_colour' }], reasons: [] }];
		});
		const { headings, text } = await main(link, own);
		expect(headings).toContain(l.kind.own_colour);
		expect(text).toContain(l.ownColourNote);
		expect(headings.join()).not.toContain(l.kind.unlocks);
	});
	it('what a list of the client shows is said as that, and what it never shows not as something that cannot be had', async () => {
		const listed = changed((copy) => {
			const one = item(copy);
			Object.assign(one, { acquisition: [], systems: undefined });
			one.moreSources = [
				{ state: 'confirmed_source', value: [{ kind: 'available_from_the_start' }, { kind: 'house_level_opens', level: 12 }], reasons: [] },
				{ state: 'candidate', value: [{ kind: 'quest_of_its_gate', target: { state: 'unavailable' } }], reasons: ['quest_only_from_the_gate_of_the_item'] }
			];
			one.moreUses = [{ state: 'confirmed_source', value: [{ kind: 'chosen_from_list', list: 'badges' }], reasons: [] }];
			Object.assign(item(copy, '2'), { acquisition: [], systems: undefined, moreSources: [{ state: 'not_observed', value: null, reasons: ['client_never_offers_it'] }] });
		});
		const { headings, text } = await main(link, listed);
		expect(headings).toEqual(expect.arrayContaining([l.kind.available_from_the_start, l.kind.house_level_opens, l.kind.chosen_from_list, m.itemLinks.kind.chosen_from_list]));
		for (const words of [l.listNote, l.list.badges, `${m.level} 12`, reason.quest_only_from_the_gate_of_the_item]) expect(text).toContain(words);
		expect((await main(`/${locale}/items/2`, listed)).text).toContain(reason.client_never_offers_it);
	});
	it('a gesture that everybody has says so, without a place that nobody knows', async () => {
		const start = changed((copy) => {
			const one = item(copy);
			Object.assign(one, { acquisition: [], moreSources: null });
			one.systems = { emote: [{ settings: 1, nameState: 'confirmed_source', appearance: null, acquisition: { state: 'confirmed_source', value: [{ method: 'available_from_the_start', viaKind: 'not_given', via: { state: 'not_given' }, quantity: { state: 'not_given' }, level: null }], reasons: [] } }] };
		});
		const { text } = await main(link, start);
		expect(text).toContain(m.method.available_from_the_start);
		expect(text).not.toContain(`${m.method.available_from_the_start}:`);
	});
	it('a thing that has to be unlocked names the item that does it', async () => {
		const unlocked = changed((copy) => {
			item(copy).moreUses = [{ state: 'confirmed_source', value: [{ kind: 'unlocks', target: to('2') }], reasons: [] }];
		});
		const { headings, text } = await main(`/${locale}/items/2`, unlocked);
		expect(headings).toContain(m.backlinks.unlock);
		expect(text).not.toContain(l.kind.unlocks);
	});
	it('why nothing is stated is said at the end, and has a line of its own only where the page says nothing else', async () => {
		const why = [reason.world_object_without_item_category, m.systems.notNone].join(m.systems.space);
		// Where there are ways it is said at the end only, and the line about nothing is not there.
		const { body } = await openPage(`/${locale}/items/2`);
		expect(beforeDetails(body)).not.toContain(why);
		expect(foldOf(body)).toContain(why);
		const bare = changed((copy) => {
			const two = item(copy, '2');
			Object.assign(two, { acquisition: [], systems: undefined });
		});
		const { lines, headings, text } = await main(`/${locale}/items/2`, bare);
		expect(lines).toContain(why);
		expect(headings).not.toContain(m.acquisition);
		expect(text).toContain(m.screen.noWay);
	});
	it('an older export is said to have no such field', async () => {
		const older = changed((copy) => {
			for (const e of copy.entities) for (const field of ['moreSources', 'moreUses', 'stations'] as const) delete (e as unknown as Record<string, unknown>)[field];
		});
		const { text } = await main(link, older);
		expect(text).toContain(l.field);
		expect((await main(`/${locale}/guide/crafting/7`, older)).text).toContain(m.questMap.notInRelease(l.stationsField));
	});
	it('a recipe has where it may be made as a candidate', async () => {
		const several = changed((copy) => (recipe(copy).stations = [{ state: 'candidate', value: [{ state: 'unavailable' }, to('1'), { state: 'unavailable' }], reasons: ['station_only_from_menu_category'] }]));
		const joined = (await main(`/${locale}/guide/crafting/7`, several)).lines;
		expect(joined.indexOf(`${m.gap.unresolved} ${m.sameEntries(2)}`)).toBeGreaterThan(0);
		const { headings, lines, hrefs } = await main(`/${locale}/guide/crafting/7`);
		expect(headings).toContain(l.stations);
		expect(lines).toContain([state.candidate, reason.station_only_from_menu_category].join(m.systems.space));
		expect(hrefs).toContain(link);
		const none = changed((copy) => Object.assign(recipe(copy), { stations: null, seenInGame: undefined }));
		expect((await main(`/${locale}/guide/crafting/7`, none)).headings).not.toContain(l.stations);
	});
});
