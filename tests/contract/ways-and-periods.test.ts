/** Who has a thing in a list of rewards, what a price buys, and what the texts say about how often something comes. */
import { categoriesOf } from '../../src/lib/server/read-model/search.ts';
import { describe, expect, it } from 'vitest';
import type { WebEntity, WebItem, WebQuest, WebShop } from '../../src/lib/contracts/web.ts';
import type { WebTournament } from '../../src/lib/contracts/guidance.ts';
import type { WebBounty } from '../../src/lib/contracts/listed.ts';
import { byRank } from '../../tools/importer/project.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { withGuidance } from '../fixtures/guidance.ts';
import { withListed } from '../fixtures/listed.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { withQuestGuidance } from '../fixtures/quests.ts';
import { withSystems } from '../fixtures/systems.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- records of a source are changed freely here */
async function load(change: (d: Record<string, any[]>) => void, prepare: ((f: Fixture) => void)[] = []) {
	const f: Fixture = fixture();
	for (const more of prepare) more(f);
	change(f.datasets as Record<string, any[]>);
	return withPackage(f, (root) => importPackage(root));
}
const read = async (...from: Parameters<typeof load>) => {
	const { report, projection } = await load(...from);
	expect(report.status).toBe('accepted');
	expect(report.issues.map((i) => i.code)).not.toContain('unknown_field');
	const all = projection!.entities;
	return { report, shops: projection!.shops, get: <E extends WebEntity>(type: E['type'], id?: number) => all.find((e): e is E => e.type === type && (id === undefined || e.id === String(id)))! };
};
const idOf = (d: Record<string, any[]>, name: string): number => d[name]![0]!.id;
const codes = async (change: Parameters<typeof load>[0]) => {
	const { report } = await load(change);
	return { status: report.status, codes: report.issues.map((i) => i.code) };
};
const lamp = (d: Record<string, any[]>) => d.items!.find((i) => i.id === 12)!;
const inClient = (value: number) => ({ value, basis: 'program', at: '0xint' });

describe('who has a thing in a list of rewards', () => {
	const holding = (held_by: unknown) => (d: Record<string, any[]>) => {
		const [way] = lamp(d).acquisition;
		lamp(d).acquisition.push({ ...way, method: 'reward_table', via_kind: 'reward_table', via: 'int_table', via_id: null, via_reference_state: null, costs: null, held_by });
	};
	const waysOf = (item: WebItem) => item.acquisition.filter((a) => a.method === 'reward_table');
	it('is named with its page, and the internal name of the table stays out', async () => {
		let quest = 0;
		const { get } = await read((d) => {
			quest = idOf(d, 'quests');
			holding([{ kind: 'quest_step', ref: { dataset: 'quests', id: quest }, objective: 'int_goal', stage: 2, order: 1 }, { kind: 'bundle', ref: { dataset: 'items', id: 11 } }])(d);
		});
		const way = waysOf(get<WebItem>('item', 12)).at(-1)!;
		expect(way.holders).toEqual([
			{ kind: 'quest_step', target: { state: 'resolved', ref: { type: 'quest', id: String(quest) } }, stage: 2 },
			{ kind: 'bundle', target: { state: 'resolved', ref: { type: 'item', id: '11' } } }
		]);
		expect(JSON.stringify(way)).not.toMatch(/int_/);
	});
	it('is not guessed from the name of the table', async () => {
		for (const none of [null, []]) {
			const { get } = await read(holding(none));
			expect(waysOf(get<WebItem>('item', 12)).at(-1)).not.toHaveProperty('holders');
		}
	});
	it('that this site does not have is said to be missing, and one of another kind stops the package', async () => {
		const { get } = await read(holding([{ kind: 'bundle', ref: { dataset: 'items', id: 999_999 } }]));
		expect(waysOf(get<WebItem>('item', 12)).at(-1)!.holders).toEqual([{ kind: 'bundle', target: { state: 'unavailable' } }]);
		expect((await codes(holding([{ kind: 'bundle', ref: { dataset: 'quests', id: 31 } }]))).codes).toContain('reference_to_wrong_type');
		expect((await codes(holding([{ kind: 'int_new', ref: { dataset: 'items', id: 11 } }]))).codes).toContain('unknown_value');
	});
});

describe('a price', () => {
	const priced = (more: object) => (d: Record<string, any[]>) => Object.assign(lamp(d).acquisition[0], more);
	it('of the recipe is told from one of the thing', async () => {
		const { get } = await read(priced({ gives: 'recipe', price_for: 'shops_without_own_price', shop_reason: 'stock_sent_by_server' }));
		expect(get<WebItem>('item', 12).acquisition[0]).toMatchObject({ gives: 'recipe', anyShop: true, shopReason: 'stock_sent_by_server' });
	});
	it('for any shop says if no shop is known to sell anything of the same kind', async () => {
		const forAny = { gives: 'item', price_for: 'shops_without_own_price' };
		const kinds = (own: string | null, sold: string | null, more: object = forAny, shops = true) => (d: Record<string, any[]>) => {
			priced(more)(d);
			for (const i of d.items!) i.category = sold;
			lamp(d).category = own;
			for (const s of d.shops!) s.stock = shops ? s.stock.map((o: any) => ({ ...o, item_id: 11 })) : [];
		};
		const wayOf = async (...of: Parameters<typeof kinds>) => (await read(kinds(...of))).get<WebItem>('item', 12).acquisition[0]!;
		expect(await wayOf('int_a', 'int_b')).toMatchObject({ anyShop: true, noShopOfKind: true });
		expect(JSON.stringify(await wayOf('int_a', 'int_b'))).not.toMatch(/int_/);
		// Sold somewhere, of an unknown kind, of the recipe, of a shop that is named, or without any shop to tell from.
		for (const none of [await wayOf('int_a', 'int_a'), await wayOf(null, 'int_b'), await wayOf('int_a', 'int_b', { ...forAny, gives: 'recipe' }), await wayOf('int_a', 'int_b', { price_for: 'named_shop' }), await wayOf('int_a', 'int_b', forAny, false)])
			expect(none).not.toHaveProperty('noShopOfKind');
	});
	it('for any shop says it of a tier too that no shop has, however many of the kind are sold', async () => {
		const tiers = (own: string[], sold: string[]) => (d: Record<string, any[]>) => {
			priced({ gives: 'item', price_for: 'shops_without_own_price' })(d);
			const tier = (tag: string) => ({ kind: 'tier', tag, name_key: null });
			for (const i of d.items!) Object.assign(i, { category: 'int_a', classification: i.classification.filter((c: any) => c.kind !== 'tier') });
			lamp(d).classification.push(...own.map(tier));
			d.items!.find((i) => i.id === 11)!.classification.push(...sold.map(tier));
			for (const s of d.shops!) s.stock = s.stock.map((o: any) => ({ ...o, item_id: 11 }));
		};
		const wayOf = async (...of: Parameters<typeof tiers>) => (await read(tiers(...of))).get<WebItem>('item', 12).acquisition[0]!;
		expect(await wayOf(['int_4'], ['int_3'])).toMatchObject({ anyShop: true, noShopOfKind: true });
		for (const sold of [await wayOf(['int_3'], ['int_3']), await wayOf([], [])]) expect(sold).not.toHaveProperty('noShopOfKind');
	});
	it('says nothing more where the export has nothing to tell', async () => {
		const { get } = await read(priced({ gives: 'item', price_for: 'named_shop', shop_reason: null, quantity_in_client: null }));
		for (const field of ['gives', 'anyShop', 'shopReason', 'countedInClient', 'holders']) expect(get<WebItem>('item', 12).acquisition[0]).not.toHaveProperty(field);
	});
	it('keeps a number that is not stated as not stated, beside the one the client counts with', async () => {
		const { get } = await read(priced({ quantity: null, quantity_in_client: inClient(1) }));
		expect(get<WebItem>('item', 12).acquisition[0]).toMatchObject({ quantity: { state: 'not_given' }, countedInClient: 1 });
		const stated = await read(priced({ quantity: 5, quantity_in_client: inClient(1) }));
		expect(stated.get<WebItem>('item', 12).acquisition[0]).not.toHaveProperty('countedInClient');
	});
	it('of a merchant likewise', async () => {
		const { shops } = await read((d) => Object.assign(d.shops![0].stock[0], { quantity: null, quantity_in_client: inClient(1) }));
		expect((shops[0] as WebShop).stock[0]).toMatchObject({ quantity: { state: 'not_given' }, countedInClient: 1 });
	});
	it('with a word that nobody knows stops the package', async () => {
		for (const more of [{ gives: 'int_new' }, { price_for: 'int_new' }, { shop_reason: 'int_new' }]) expect((await codes(priced(more))).codes).toContain('unknown_value');
	});
});

describe('the grades of a thing', () => {
	it('stand from the lowest on, what is no grade after them, and everything else where it was', async () => {
		const names = ['common', 'epic', 'int_large', 'mythic', 'rare', 'uncommon'];
		const { projection } = await load((d) => {
			lamp(d).classification = [...names.slice(0, 3), 'int_series', ...names.slice(3)].map((tag) => ({ kind: tag === 'int_series' ? 'series' : 'rarity', tag, name_key: null }));
		});
		const { classification } = projection!.entities.find((e): e is WebItem => e.type === 'item' && e.id === '12')!;
		expect(classification.map((c) => c.kind)).toEqual(['rarity', 'rarity', 'rarity', 'series', 'rarity', 'rarity', 'rarity']);
		expect(byRank(names.map((tag) => ({ kind: 'rarity', tag }))).map((c) => c.tag)).toEqual(['common', 'uncommon', 'rare', 'epic', 'mythic', 'int_large']);
	});
});

describe('the title of the menu of a shop', () => {
	const title = (d: Record<string, any[]>, id: string) => Object.assign(d.shops![0], { name_ref: { dataset: 'shops', id, field: 'name' } });
	it('is a word of the shop, and its internal name stays out', async () => {
		const f = fixture();
		title(f.datasets as Record<string, any[]>, 'int_shop');
		f.datasets['localization/en']!.push({ dataset: 'shops', id: 'int_shop', field: 'name', key: 'IntShopKey', text: 'Reed stall' });
		const { report, projection } = await withPackage(f, (root) => importPackage(root));
		expect(report.issues.filter((i) => i.level !== 'warning')).toEqual([]);
		const { name } = projection!.shops[0]!;
		expect(name).toMatchObject({ state: 'resolved' });
		expect(projection!.labels.filter((l) => 'label' in name! && l.label === name.label).map((l) => l.text)).toContain('Reed stall');
		expect(JSON.stringify(projection)).not.toMatch(/int_shop|IntShopKey/);
	});
	it('without a text is no name', async () => {
		const { shops } = await read((d) => title(d, 'int_silent'));
		expect(shops[0]!.name).toEqual({ state: 'no_text' });
	});
});

describe('how often something comes', () => {
	const said = (period: string, meaning: string, about: string) => ({ period, meaning, about, basis: 'text_of_the_game', key: 'IntKey', ref: { dataset: 'quests', id: 1, field: 'name' } });
	it('is kept where a text says so, with what it is about', async () => {
		const { get } = await read((d) => {
			d.quests![0].stated_periods = [said('daily', 'comes_again', 'beacon_offering'), said('daily', 'comes_again', 'beacon_offering')];
			d.tournaments![0].stated_periods = [said('hourly', 'starts', 'int_kind_tournament')];
		}, [withGuidance]);
		const listed = await read((d) => (d.bounties![0].stated_periods = [said('weekly', 'comes_again', 'beacon_offering')]), [withListed]);
		expect(get<WebQuest>('quest').statedPeriods).toEqual([{ period: 'daily', meaning: 'comes_again', about: 'beacon_offering' }]);
		expect(get<WebTournament>('tournament').statedPeriods).toEqual([{ period: 'hourly', meaning: 'starts', about: 'tournament' }]);
		expect(listed.get<WebBounty>('bounty').statedPeriods).toEqual([{ period: 'weekly', meaning: 'comes_again', about: 'beacon_offering' }]);
	});
	it('is left out where no text says it', async () => {
		const { get } = await read((d) => (d.quests![0].stated_periods = null));
		expect(get('quest')).not.toHaveProperty('statedPeriods');
	});
	it('of something new is kept without its internal word, and a new period stops the package', async () => {
		const { get, report } = await read((d) => (d.quests![0].stated_periods = [said('monthly', 'limit', 'int_thing')]));
		expect(get<WebQuest>('quest').statedPeriods).toEqual([{ period: 'monthly', meaning: 'limit', about: 'other' }]);
		expect(report.issues.map((i) => i.code)).toContain('unknown_value');
		expect((await codes((d) => (d.quests![0].stated_periods = [said('int_new', 'limit', 'x')]))).status).not.toBe('accepted');
	});
});

describe('a step whose words speak of days', () => {
	const ending = (step: unknown, day_flag?: unknown) => (d: Record<string, any[]>) => {
		const guidance = d.quests!.find((q) => q.id === 32)!.calendar_guidance;
		guidance.entries[0].step = step;
		if (day_flag !== undefined) guidance.day_flag = day_flag;
	};
	const step = { objective: 'int_goal', stage: 0, order: 1, quest_id: null, unlock: null, unlock_listed_by: [] };
	const quest31 = { state: 'resolved', ref: { type: 'quest', id: '31' } };
	const endsOf = async (raw: unknown) => (await read(ending(raw), [withQuestGuidance])).get<WebQuest>('quest', 32).calendarGuidance!.value![0]!.ends;
	it('says with what it ends, and no date', async () => {
		expect(await endsOf({ ...step, ends_with: 'quest_completed', quest_id: 31 })).toEqual({ kind: 'quest_completed', quest: quest31 });
		expect(await endsOf({ ...step, ends_with: 'unlock_owned', unlock: 'int_unlock', unlock_listed_by: [{ quest_id: 31, stage: 0, state: 'candidate' }] })).toEqual({ kind: 'unlock_owned', listedBy: [quest31] });
		expect(await endsOf({ ...step, ends_with: 'int_other' })).toEqual({ kind: 'other' });
		expect(await endsOf(null)).toBeUndefined();
	});
	it('keeps the setting of the quest', async () => {
		expect((await read(ending(null, true), [withQuestGuidance])).get<WebQuest>('quest', 32).calendarGuidance!.flag).toBe(true);
		expect((await read(ending(null), [withQuestGuidance])).get<WebQuest>('quest', 32).calendarGuidance).not.toHaveProperty('flag');
	});
});

describe('the season of a material', () => {
	it('is one choice for all seasons that some language calls the same, and two for others', () => {
		const labels = [[1, 'en', 'Cold'], [1, 'ja', 'さむい'], [2, 'en', 'Chilly'], [2, 'ja', 'さむい'], [3, 'en', 'Early cold'], [3, 'ja', 'はやい']].map(([label, locale, text]) => ({ label, locale, text }) as never);
		const of = (kind: 'season' | 'series') => categoriesOf([1, 2, 3].map((label) => ({ kind, label, nameless: false, id: String(label) })), labels);
		const { categories, keys } = of('season');
		expect([categories.map((c) => c.key), keys.get('season|1') === keys.get('season|2')]).toEqual([['season:cold', 'season:early-cold'], true]);
		expect(of('series').categories).toHaveLength(3);
	});
	it('is one of its classes, once for all settings, and nothing where no tag sorts it', async () => {
		const { projection } = await load(() => {}, [withSystems]);
		const items = projection!.entities.filter((e): e is WebItem => e.type === 'item');
		const tagsOf = (item: WebItem) => [...new Map((item.systems?.resource ?? []).flatMap((r) => r.season?.value ?? []).map((l) => [JSON.stringify(l), l])).values()];
		expect(items.filter((i) => tagsOf(i).length > 0).length).toBeGreaterThan(0);
		for (const item of items) expect(item.classification.filter((c) => c.kind === 'season').map((c) => c.label)).toEqual(tagsOf(item));
	});
});
