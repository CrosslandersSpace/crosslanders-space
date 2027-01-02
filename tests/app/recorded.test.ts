/** The facts that exports got last, on their pages. */
import { describe, expect, it } from 'vitest';
import type { Quantity } from '../../src/lib/contracts/web.ts';
import type { CheckedLimit, SeenLimit } from '../../src/lib/contracts/recorded.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { placesInLists } from '../../src/lib/state-texts.ts';
import { sampleItemTexts } from '../../src/lib/server/read-model/sample-recorded.ts';
import { beforeDetails, elements, foldOf, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

type Reader = Parameters<typeof openPage>[1];
const main = async (path: string, reader?: Reader) => {
	const { body } = await openPage(path, reader);
	/** What stands in the fold at the end. */
	const end = elements(body, 'details').filter((d) => 'data-about' in d.attributes).map(textOf).join(' ').replace(/\s+/g, ' ');
	return { end, text: textOf(body).replace(/\s+/g, ' '), hrefs: elements(body, 'a').map((a) => a.attributes.href), lines: elements(body, 'p', 'li').map((e) => textOf(e).replace(/\s+/g, ' ').trim()) };
};
const line = (lines: string[], title: string) => lines.find((l) => l.startsWith(`${title}:`)) ?? '';
/** An export from before all of these. */
const older = changed((copy) => {
	for (const e of copy.entities as unknown as (Record<string, unknown> & { festival?: Record<string, unknown> })[]) {
		for (const field of ['checkedLimit', 'howToUse', 'inspectTexts', 'purchaseCondition', 'tradeMarks', 'cooperation', 'respawn', 'memberGate', 'specialActivity', 'beaconStates', 'friendLevels', 'found', 'nameCount', 'activity']) delete e[field];
		if (e.type === 'guild_role') for (const field of ['items', 'limits']) delete e[field];
		delete e.festival?.period;
	}
});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const r = m.recorded;
	const { reason, state } = m.systems;
	it('an item has the names of its tags as candidates, and both if its settings differ', async () => {
		const { lines, text } = await main(`/${locale}/items/1`);
		const said = line(lines, r.trade);
		for (const words of [r.tradeMark.tradable, r.tradeMark.not_tradable, state.candidate, reason.name_of_tag_only]) expect(said).toContain(words);
		expect(text).toContain(r.tradeDiffers);
		expect(text).toContain(r.tradeOpen);
		expect(line(lines, r.cooperation)).toContain(reason.effect_not_confirmed);
		expect(line(lines, r.respawn)).toBe(`${r.respawn}: ${[state.unknown, reason.no_respawn_field_in_resource_entry, reason.rest_of_config_not_understood].join(m.systems.space)}`);
	});
	it('says what the menu for gifts offers, and that selling is open', async () => {
		const page = (giftMenu: boolean, sold = false) =>
			main(
				`/${locale}/items/2`,
				changed((copy) => {
					const value: ('tradable' | 'not_tradable')[] = [giftMenu ? 'tradable' : 'not_tradable'];
					for (const e of copy.entities) if (e.type === 'item' && e.id === '2') {
						e.tradeMarks = [{ settings: 1, claim: { state: 'confirmed_source', value, reasons: [] }, giftMenu }];
						if (!sold) e.sellMenu = null;
					}
				})
			);
		expect(line((await page(false)).lines, r.trade)).toBe(`${r.trade}: ${r.tradeMark.not_tradable} – ${r.giftMenu.notOffered}`);
		const { lines, text } = await page(true);
		expect(line(lines, r.trade)).toBe(`${r.trade}: ${r.tradeMark.tradable} – ${r.giftMenu.offered}`);
		expect(text).toContain(r.saleOpen);
		expect(text).not.toContain(r.tradeOpen);
		// What the menu for selling does was read: only the server stays open.
		const inMenu = (await page(true, true)).text;
		expect(inMenu).toContain(r.saleServerOpen);
		expect(inMenu).not.toContain(r.saleOpen);
		// Of the settings of the other item the program was not read.
		expect((await main(`/${locale}/items/1`)).text).not.toContain(r.saleOpen);
	});
	it('tells the steps of a tool by what the game client does with a lower one', async () => {
		const { toolStep, program } = m.systems;
		const list = await main(`/${locale}/guide/crafting?list=harvest`);
		// On the tiles in a few words; how that is known stands on the screen of the thing.
		for (const words of [m.places.tool.required(''), m.places.tool.better_with('')]) expect(list.text).toContain(words.trim());
		// On the screen of an item where that is from stands at the end, and a step without a name is no line.
		const { body } = await openPage(`/${locale}/items/1`);
		const before = beforeDetails(body);
		for (const title of [toolStep.required, toolStep.better_with]) expect(before).toContain(`${title}: `);
		for (const words of [toolStep.named, program]) expect(before).not.toContain(words);
		for (const words of [m.about.works, toolStep.named, reason.tool_step_lists_no_lower_step]) expect(foldOf(body)).toContain(words);
	});
	it('says of the number of an objective whether the game files state it', async () => {
		const { text } = await main(`/${locale}/guide/quests/5`);
		expect(text).toContain(m.countsTo(1, false));
		expect(text).toContain(m.countsTo(3, true));
		expect(m.countsTo(1, false)).not.toBe(m.countsTo(1, true));
	});
	it('says once that the game files state no number for what a photo shows', async () => {
		const page = async (quantity: Quantity) => {
			const reader = changed((copy) => {
				for (const e of copy.entities)
					if (e.type === 'quest' && e.id === '5')
						e.objectives = [{ ...e.objectives[0]!, numbers: [{ slot: 'quantity', subject: 0, quantity, unit: 'not_applicable' }], required: { value: 1, basis: 'client' } }];
			});
			return (await main(`/${locale}/guide/quests/5`, reader)).lines;
		};
		const number = `${m.valueSlot.quantity}:`;
		const open = await page({ state: 'not_given' });
		expect(open).toContain(m.countsTo(1, false));
		expect(open.filter((l) => l.startsWith(number))).toEqual([]);
		// A number of the files stays.
		expect((await page({ state: 'given', value: 2 })).filter((l) => l.startsWith(number))).toHaveLength(1);
	});
	it('an item has the words of the game about using it and looking at it, each once', async () => {
		const { text, lines } = await main(`/${locale}/items/1`);
		const said = (label: number) => (sampleItemTexts.find((t) => t.label === label && t.locale === locale) ?? sampleItemTexts.find((t) => t.label === label)!).text;
		for (const words of [r.howToUse, r.inspect, r.inspectOpen, m.systems.template, said(33)]) expect(text).toContain(words);
		const [sure, open] = [32, 31].map((label) => lines.filter((l) => l.startsWith(said(label))));
		expect(sure).toEqual([said(32)]);
		expect(open).toEqual([`${said(31)} ${m.about.perhaps}`]);
		expect(text).toContain(`${state.candidate}${m.systems.space}${reason.use_only_stated_in_a_text}`);
		expect((await main(`/${locale}/items/2`)).text).not.toContain(r.howToUse);
	});
	describe('the limit of an item', () => {
		const t = m.item;
		const seen = (meaning: SeenLimit['meaning'], value: number, day = 5): SeenLimit => ({ meaning, value, reported: { year: 2026, month: 1, day } });
		const day = (n: number) => (locale === 'en' ? `January ${n}, 2026` : `2026年1月${n}日`);
		const files = t.limit({ state: 'given', value: 50 });
		const say = async (checkedLimit?: CheckedLimit[]) => {
			const reader = changed((copy) => {
				for (const e of copy.entities) if (e.type === 'item' && e.id === '1') Object.assign(e, { checkedLimit });
			});
			return (await main(`/${locale}/items/1`, reader)).text;
		};
		it('is what it was seen to be, with the day of the report', async () => {
			const text = await say([{ state: 'confirmed_observation', reasons: [], meaning: 'holding_limit', seen: [seen('holding_limit', 50)] }]);
			expect(text).toContain(`${files} ${t.limitSeen(seen('holding_limit', 50), true, day(5))}`);
			expect(text).toMatch(locale === 'en' ? /reported on January 5, 2026/ : /報告日: 2026年1月5日/);
			for (const words of [t.limitOpen, t.limitPartly, ...Object.values(t.limitDiffers)]) expect(text).not.toContain(words);
			// The other meaning is a sentence of its own.
			expect(await say([{ state: 'confirmed_observation', reasons: [], meaning: 'one_stack', seen: [seen('one_stack', 50)] }])).toContain(t.limitSeen(seen('one_stack', 50), true, day(5)));
		});
		it('is one sentence where the program says what it is, and is not called checked', async () => {
			const read = (over = {}): CheckedLimit[] => [{ state: 'confirmed_source', reasons: [], meaning: 'holding_limit', seen: [], ...over }];
			const text = await say(read());
			expect(text).toContain(m.screen.limit.holding_limit(50));
			// Where that is from stands at the end.
			expect(text).toContain(t.limitRead.holding_limit(50));
			expect(t.limitRead.holding_limit(50)).toContain(locale === 'en' ? 'read from how the game works' : 'ゲームの仕組みから読み取り');
			for (const words of [files, t.limitOpen, t.limitPartly]) expect(text).not.toContain(words);
			for (const words of [t.limitRead.one_stack(50), m.screen.limit.one_stack(50)]) expect(await say(read({ meaning: 'one_stack' }))).toContain(words);
			expect(await say(read({ partly: true }))).toContain(`${files} ${m.screen.limit.holding_limit(50)}${m.systems.space}${t.limitPartly}`);
			const differs = await say([{ state: 'conflict', reasons: ['observed_meaning_differs'], meaning: null, seen: [seen('one_stack', 50)] }]);
			expect(differs).toContain(t.limitDiffers.client);
			expect(differs).not.toContain(t.limitDiffers.observed_meaning_differs);
		});
		it('is open without the field', async () => {
			expect(await say()).toContain(`${files}${m.systems.space}${t.limitOpen}`);
		});
		it('has both numbers if they differ, and none is called checked', async () => {
			const text = await say([{ state: 'conflict', reasons: ['observed_value_differs'], meaning: 'holding_limit', seen: [seen('holding_limit', 40)] }]);
			expect(text).toContain(`${files} ${t.limitSeen(seen('holding_limit', 40), false, day(5))}${m.systems.space}${t.limitDiffers.observed_value_differs}`);
			expect(text).not.toContain(t.limitSeen(seen('holding_limit', 40), true, day(5)));
		});
		it('has every meaning that was seen, and says that they do not agree', async () => {
			const all = [seen('holding_limit', 50), seen('one_stack', 50, 6), seen('one_stack', 50, 7)];
			const text = await say([{ state: 'conflict', reasons: ['observed_meaning_differs'], meaning: null, seen: all }]);
			for (const words of [t.limitSeen(all[0]!, false, day(5)), t.limitSeen(all[1]!, false, [day(6), day(7)].join(m.search.between)), t.limitDiffers.observed_meaning_differs]) expect(text).toContain(words);
			expect(text).not.toContain(t.limitDiffers.observed_value_differs);
		});
		it('stays open for the settings that nobody looked at', async () => {
			expect(await say([{ state: 'confirmed_observation', reasons: [], meaning: 'one_stack', seen: [seen('one_stack', 20)], partly: true }])).toContain(t.limitPartly);
		});
	});
	it('an item with one text for looking at it does not speak of several', async () => {
		const one = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'item' && e.id === '1') e.inspectTexts = e.inspectTexts!.slice(0, 1);
		});
		const { text } = await main(`/${locale}/items/1`, one);
		expect(text).toContain(r.inspectWhen);
		expect(text).not.toContain(r.inspectOpen);
	});
	it('an item does not say a text twice that is its description', async () => {
		const same = changed((copy) => {
			for (const t of copy.texts) if (t.ref.id === '1' && t.field === 'description') t.text = sampleItemTexts.find((l) => l.label === 31 && l.locale === t.locale)?.text ?? t.text;
		});
		const { text } = await main(`/${locale}/items/1`, same);
		expect(text.split(sampleItemTexts.find((l) => l.label === 31 && l.locale === locale)!.text)).toHaveLength(2);
	});
	it('an item without a mark is not called tradable or not', async () => {
		const { text } = await main(`/${locale}/items/2`);
		for (const mark of Object.values(r.tradeMark)) expect(text).not.toContain(mark);
		expect(text).toContain(r.trade);
		expect(text).toContain(reason.no_condition_field_in_purchase_options);
		expect(text).not.toContain(m.questMap.notInRelease('').slice(0, 12));
	});
	it('a guild names its states without the one that holds now', async () => {
		const { text } = await main(`/${locale}/guide/guild`);
		for (const words of [r.beaconStates, r.beaconNow, r.inList(1, m.details.stateLevels(1, 2))]) expect(text).toContain(words);
		const roles = await main(`/${locale}/guide/guild?list=roles`);
		expect(roles.hrefs.some((h) => h?.startsWith(`/${locale}/items/1?`))).toBe(true);
		expect(roles.text).toContain(reason.numbers_not_understood);
	});
	it('a role has its limits, and its text is filled with them and with its own name', async () => {
		const { systems } = m;
		const path = `/${locale}/guide/guild?list=roles`;
		const roles = await main(path);
		for (const [limit, n] of [['proposals', 6], ['stashes', 3], ['storageDeletes', 0]] as const) expect(roles.lines).toContain(`${systems.roleLimit[limit]} ${n}`);
		expect(roles.text.split(systems.roleLimitsNote)).toHaveLength(2);
		const filled = async (reader?: Reader) => {
			const text = elements((await openPage(path, reader)).body, 'p').find((p) => p.attributes.class?.split(' ').includes('template'))!;
			return { words: elements(text, 'span').filter((s) => s.attributes.class?.split(' ').includes('inferred')).map(textOf), text: textOf(text) };
		};
		const name = { en: 'Sample Gardener', ja: 'サンプルの庭師' }[locale];
		expect(await filled()).toMatchObject({ words: [name, '6'] });
		// In words too, and what nobody can fill stays a gap.
		expect(roles.text.split(systems.filledMark)).toHaveLength(2);
		expect((await filled()).text).toContain(systems.gap);
		// Not read for this version: the name is still its own, and no number is made up.
		const unread = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'guild_role') e.limits = null;
		});
		expect((await filled(unread)).words).toEqual([name]);
		const { text } = await main(path, unread);
		expect(text).toContain(systems.roleLimitsNotRead);
		expect(text).not.toContain(systems.roleLimitsNote);
	});
	it('an item leads to the roles that name it', async () => {
		const { text, hrefs } = await main(`/${locale}/items/1`);
		expect(text).toContain(m.backlinks.guild_role);
		expect(hrefs).toContain(`/${locale}/guide/guild?list=roles#role-13`);
		const roles = (await openPage(`/${locale}/guide/guild?list=roles`)).body;
		expect(elements(roles, 'h3').map((h) => h.attributes.id)).toContain('role-13');
	});
	it('an objective says in words what is used, dyed and where, and how many players', async () => {
		const { text, lines, hrefs } = await main(`/${locale}/guide/quests/5`);
		const slot = m.valueSlot;
		expect(line(lines, slot.players)).toBe(`${slot.players}: 5`);
		expect(line(lines, slot.object)).toBe('');
		expect(line(lines, `${slot.dye} (${m.role.any})`)).not.toBe('');
		expect(line(lines, slot.station)).not.toBe('');
		expect(line(lines, `${slot.use} (${m.oneOf})`)).toContain(' / ');
		expect(hrefs.some((h) => h?.startsWith(`/${locale}/items/1`))).toBe(true);
		expect(text).toContain(m.objectiveOpen);
	});
	it('a festival has a length from texts, and no dates', async () => {
		const { text, lines, end } = await main(`/${locale}/guide/activities`);
		const said = line(lines, r.period);
		for (const words of [r.days(14), r.statedBy.announcement, r.statedBy.progression, m.about.perhaps]) expect(said).toContain(words);
		for (const words of [reason.length_from_text_only, reason.single_run_not_stated]) expect(end).toContain(words);
		expect(text).toContain(m.systems.festivalNote);
		expect(text).toContain(m.systems.silent(r.periodOpen));
	});
	it('a tournament and a tutorial say where they tell about the activity', async () => {
		const cup = await main(`/${locale}/guide/activities/17`);
		expect(cup.text).toContain(r.activityNote);
		expect(line(cup.lines, r.activityPart.participation)).toContain(r.seeAbove(m.guidance.entry));
		expect(line(cup.lines, r.activityPart.rules)).toContain(r.inDescription);
		expect(line(cup.lines, r.activityPart.rules)).toContain(r.numbers);
		const tutorial = await main(`/${locale}/guide/help/18`);
		expect(line(tutorial.lines, r.activityPart.rules)).toContain(r.inMessage(2));
		expect(tutorial.text).toContain(r.hiddenText);
		expect(tutorial.text).toContain(m.systems.silent([r.activityPart.participation, r.activityPart.rewards].join(m.search.between)));
		// The export has the field, and says nothing about this one.
		const other = await main(`/${locale}/guide/activities/16`);
		expect(other.text).not.toContain(r.activity);
	});
	it('a landmark leads to general guidance, and does not take the box for the place of discovery', async () => {
		const { text, hrefs } = await main(`/${locale}/guide/explore/15`);
		for (const words of [r.names(3), reason.condition_not_stated_for_landmark, r.box('24 × 24 × 12'), r.boxOpen]) expect(text).toContain(words);
		expect(hrefs).toContain(`/${locale}/guide/help/18`);
	});
	it('a quest calls the membership a candidate', async () => {
		const { lines, end } = await main(`/${locale}/guide/tasks/4`);
		for (const words of [r.memberGate.cozy_club_named, m.about.perhaps]) expect(line(lines, r.member)).toContain(words);
		// Why, once at the end, below what it is about.
		for (const words of [r.member, state.candidate, reason.name_of_objective_only]) expect(end).toContain(words);
		expect((await main(`/${locale}/guide/quests/83`)).text).not.toContain(`${r.member}:`);
	});
	it('a quest of a special activity names a festival only if there is one, as a candidate', async () => {
		const [likely, open] = await Promise.all(['tasks/4', 'quests/5'].map(async (path) => line((await main(`/${locale}/guide/${path}`)).lines, r.special)));
		for (const words of [r.specialSaid, r.likelyFestival, m.about.perhaps]) expect(likely).toContain(words);
		const { end } = await main(`/${locale}/guide/tasks/4`);
		for (const words of [r.special, state.candidate, reason.festival_by_icon_dates_not_in_config]) expect(end).toContain(words);
		expect(open).toBe(`${r.special}: ${r.specialSaid} ${reason.festival_quest_by_client_which_and_dates_not_in_config}`);
	});
	it('a festival lists the quests that are likely for it, and says how sure that is', async () => {
		const { text, hrefs } = await main(`/${locale}/guide/activities`);
		const after = text.slice(text.indexOf(m.backlinks.festival_quest));
		expect(text.split(m.backlinks.festival_quest)).toHaveLength(2);
		for (const words of [state.candidate, r.festivalQuestsNote]) expect(after).toContain(words);
		expect(hrefs.filter((h) => h?.startsWith(`/${locale}/guide/tasks/4`))).toHaveLength(1);
		// A quest without a festival is in no such list.
		expect(hrefs.some((h) => h?.startsWith(`/${locale}/guide/quests/5`))).toBe(false);
		expect((await main(`/${locale}/guide/activities`, older)).text).not.toContain(m.backlinks.festival_quest);
	});
	it('an older release says that it does not have them', async () => {
		const says = async (path: string, ...titles: string[]) => {
			const { text } = await main(`/${locale}/${path}`, older);
			for (const title of titles) expect(text.split(m.questMap.notInRelease('').slice(0, 12)).slice(1).some((s) => s.includes(title)), `${path} ${title}`).toBe(true);
			return text;
		};
		expect(await says('items/1', r.howToUse, r.inspect, r.trade, r.cooperation, r.respawn)).not.toContain(r.marks);
		await says('items/2', r.purchase);
		await says('guide/tasks/4', r.member, r.special);
		// Said once above them all, not for each.
		const activities = await says('guide/activities', r.period, r.friendship);
		expect(activities.split(m.questMap.notInRelease('').slice(0, 12))).toHaveLength(2);
		await says('guide/guild', r.beaconStates);
		await says('guide/guild?list=roles', r.roleItems, m.systems.roleLimits);
		await says('guide/activities/17', r.activity);
		// An export without it for tutorials can also be a newer one, which counts none of them as an activity.
		expect((await main(`/${locale}/guide/help/18`, older)).text).not.toContain(r.activity);
		const landmark = await main(`/${locale}/guide/explore/15`, older);
		expect(landmark.text).toContain(m.guidance.notRead([m.guidance.location, m.guidance.discovery, m.guidance.facilities].join(m.search.between)));
		expect((await main(`/${locale}/guide/explore?list=landmarks`, older)).text).toContain(m.guidance.landmarks);
	});
});

it('levels in a row are one place of a list', () => {
	expect(placesInLists([{ list: 1, level: 3 }, { list: 0, level: 1 }, { list: 0, level: 0 }, { list: null, level: 4 }, { list: 1, level: 5 }])).toEqual([
		{ list: 0, from: 0, to: 1 },
		{ list: 1, from: 3, to: 3 },
		{ list: 1, from: 5, to: 5 },
		{ list: null, from: 4, to: 4 }
	]);
});
it('a withdrawn thing that these facts name says only that it is not shown', async () => {
	const { withoutWithdrawn } = await import('../../src/lib/contracts/conceal.ts');
	const { sample } = await import('../../src/lib/server/read-model/sample.ts');
	const left = JSON.stringify(withoutWithdrawn(sample.entities.filter((e) => ['13', '15'].includes(e.id)), [{ type: 'item', id: '1' }, { type: 'tutorial', id: '18' }]));
	expect(left).not.toMatch(/"id":"1"|"id":"18"/);
	// The place where it stands names it too.
	expect(left.match(/not_shown/g)).toHaveLength(3);
});
