/** Shared goals, bounties, events, controls, settings, signs, phrases, and what characters say about gifts, on the pages. */
import { describe, expect, it } from 'vitest';
import type { WebAnnouncement } from '../../src/lib/contracts/guidance.ts';
import type { WebCharacter, WebItem } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { readSiteConditions } from '../../src/lib/search-address.ts';
import { sampleSource } from '../../src/lib/server/read-model/read.ts';
import { readSiteSearch } from '../../src/lib/server/read-model/site-search.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const main = async (path: string, reader?: Parameters<typeof openPage>[1]) => {
	const { body, status } = await openPage(path, reader);
	const words = (e: Parameters<typeof textOf>[0]) => textOf(e).replace(/\s+/g, ' ').trim();
	return {
		status,
		text: words(body),
		hrefs: elements(body, 'a').map((a) => a.attributes.href),
		folded: elements(body, 'details').map(words),
		rows: elements(body, 'tr').map(words),
		cards: elements(body, 'section').map(words)
	};
};

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const r = m.recorded;
	const at = (path: string) => `/${locale}/guide/${path}`;

	it('goals say what counts and lead to their own pages', async () => {
		const { text, hrefs } = await main(at('activities?list=shared_goals'));
		expect(text).toContain(m.listed.sharedGoals);
		expect(text).toContain(m.systems.meaning.candidate);
		for (const id of ['61', '62']) {
			expect(hrefs.some((h) => h?.startsWith(at(`activities/${id}`)))).toBe(true);
			expect(text).not.toContain(m.systems.numberHere(id));
		}
	});
	it('the page of a goal says what is open, and never which number is the target', async () => {
		const { text, hrefs } = await main(at('activities/61'));
		for (const words of [m.systems.state.candidate, m.systems.reason.target_number_not_marked, m.listed.targetOpen, m.listed.numbersDiffer, m.systems.rawNote]) expect(text).toContain(words);
		expect(hrefs).toEqual(expect.arrayContaining([at('activities/63'), `/${locale}/items/1`, `/${locale}/items/2`]));
		// The one of the same name is in the list beside.
		expect(hrefs.some((h) => h?.startsWith(at('activities/62')))).toBe(true);
		expect(text).not.toContain(m.listed.second);
		expect((await main(at('activities/62'))).text).toContain(m.listed.secondOpen);
	});
	it('a bounty leads to its goal', async () => {
		const { text, hrefs } = await main(at('activities/63'));
		expect(hrefs).toContain(at('activities/61'));
		// Nothing that could be read as the target.
		for (const words of [`${m.listed.redeemed}: ${m.listed.perDay('3')}`, m.listed.secondLimit, m.systems.reason.time_of_overall_limit_not_known, m.listed.targetSent]) expect(text).toContain(words);
		expect(text).not.toContain(m.listed.targetOpen);
		expect((await main(at('activities?list=bounties'))).hrefs.some((h) => h?.startsWith(at('activities/63')))).toBe(true);
	});
	it('events lead to their texts, with what those speak about', async () => {
		const { text, hrefs } = await main(at('activities?list=events'));
		expect(hrefs.some((h) => h?.startsWith(at('news/19')))).toBe(true);
		expect(hrefs.some((h) => h?.startsWith(at('news/20')))).toBe(false);
		expect(text).toContain(`${m.listed.says}: ${m.recorded.activityPart.participation}`);
		expect(text).toContain(`${m.listed.scenario} (${m.systems.mark.candidate})`);
		expect((await main(at('activities?list=events&kind=event_part:rules'))).hrefs.some((h) => h?.startsWith(at('news/19')))).toBe(true);
	});
	it('the text of an event has the words of a sign that belongs to it by name', async () => {
		const { text } = await main(at('news/19'));
		for (const words of [m.recorded.onSign, m.systems.reason.sign_linked_by_name, m.systems.reason.announcement_linked_by_name]) expect(text).toContain(words);
		expect(text).not.toContain(m.recorded.activityNote);
	});
	it('controls are a board of keys for each device', async () => {
		const { body } = await openPage(at('help?list=controls'));
		const text = textOf(body).replace(/\s+/g, ' ');
		const keysOf = (device: string) => elements(body, 'ul').filter((u) => u.attributes['data-device'] === device).flatMap((u) => elements(u, 'kbd')).map((k) => textOf(k).trim());
		expect(text).toContain(m.listed.controls);
		// In the order in which they lie on the keyboard.
		expect(keysOf('keyboard')).toEqual(['G', m.listed.keys.space]);
		expect(keysOf('gamepad')).toContain(m.listed.keys.face_bottom);
		expect(text).toContain(m.listed.noKey);
		expect(text).toContain(m.systems.reason.no_default_key);
	});
	it('settings stand under their page of the menu with their options', async () => {
		const { text, cards: all } = await main(at('help?list=settings'));
		// The first is the screen around them.
		const cards = all.slice(1);
		expect(text).toContain(locale === 'en' ? 'Sample Display' : 'サンプルの表示');
		expect(cards[0]).toContain(locale === 'en' ? 'Soft / Sharp' : 'やわらかい / くっきり');
		expect(text).toContain(m.systems.reason.option_without_text_key);
	});
	it('signs and phrases have their texts, in another language if there is no other', async () => {
		const signs = await main(at('explore?list=signs'));
		expect(signs.text).toContain('Mind the kites.');
		expect(signs.text).toContain(m.listed.signs);
		const lines = await main(at('social?list=chat_expressions'));
		expect(lines.text).toContain(locale === 'en' ? 'Good day!' : 'こんにちは!');
		expect(lines.text).toContain(m.listed.expressions);
	});
	it('what a character says about gifts is folded', async () => {
		const { folded, text } = await main(at('people/3'));
		expect(text).toContain(m.listed.giftReactionsNote);
		expect(folded.find((t) => t.startsWith(m.listed.showTexts))).toContain(locale === 'en' ? 'A stone! For me?' : '石!私に?');
	});
	it('what can tell a story is folded behind a warning', async () => {
		const { folded, text } = await main(at('people/3'));
		expect(text).toContain(m.lore.lookalikeNote);
		expect(folded.filter((t) => t.startsWith(m.listed.mayTell))).toHaveLength(1);
		const spoiled = changed((copy) => {
			const person = copy.entities.find((e) => e.id === '3') as WebCharacter;
			person.lookalike = null;
			person.relations = [{ kind: 'aim', others: [{ who: { state: 'resolved', ref: { type: 'character', id: '3' } }, quests: [] }], withoutId: 0, spoiler: true }];
		});
		expect((await main(at('people/3'), spoiled)).folded.filter((t) => t.startsWith(m.listed.mayTell))).toHaveLength(1);
	});
	it('an item says what the menu for selling does, and that it is no price', async () => {
		const { text } = await main(`/${locale}/items/2`);
		for (const words of [r.sellMenu.listed, r.sellMenu.after.materials, r.sellMenu.differs, r.sellMenu.open]) expect(text).toContain(words);
		expect((await main(`/${locale}/items/1`)).text).not.toContain(r.sellMenu.open);
	});
	it('a home has a line for each kind of thing, and the numbers by level folded', async () => {
		const { text, folded, rows } = await main(at('activities'));
		for (const words of [r.limits.house, r.limitsNote, r.limitSpan(50, 350), r.limitOthers]) expect(text).toContain(words);
		const levels = folded.find((t) => t.replace(/\s/g, '').startsWith(`${r.limitLevels}${r.limitLevel}`.replace(/\s/g, '')))!;
		expect(levels).toContain('350');
		// The kind that no level raises is not in the table.
		expect(rows.filter((row) => /^[1-7](50|\d00|\d50)$/.test(row.replace(/\s/g, '')))).toHaveLength(7);
		expect(levels).not.toContain('12');
	});
	it('what keeps one from selling a thing stands beside its price, if all its settings say so', async () => {
		const menu = (...values: unknown[]) => changed((copy) => {
			(copy.entities.find((e) => e.id === '2') as { sellMenu: unknown }).sellMenu = values.map((value) => ({ settings: 1, claim: { state: 'confirmed_source', value, reasons: [] } }));
		});
		const after = { listed: true, unlock: { of: 'materials', item: { state: 'unavailable' } } };
		const { short } = r.sellMenu;
		const said = async (...values: unknown[]) => { const { text } = await main(`/${locale}/items/2`, menu(...values)); return Object.values(short).filter((s) => text.includes(s)); };
		expect(await said(after)).toEqual([short.materials]);
		expect(await said({ listed: false, unlock: null })).toEqual([short.none]);
		expect(await said({ listed: true, unlock: null })).toEqual([]);
		expect(await said({ listed: true, unlock: null }, after)).toEqual([]);
	});
	it('both sides of a contradiction are shown', async () => {
		const both = changed((copy) => {
			(copy.entities.find((e) => e.id === '3') as WebCharacter).nature = { state: 'conflict', value: 'both_stated', reasons: ['person_and_spirit_both_stated'] };
		});
		const { text } = await main(at('people/3'), both);
		for (const words of [m.lore.natureOf.both_stated, m.systems.state.conflict, m.systems.reason.person_and_spirit_both_stated]) expect(text).toContain(words);
	});
	it('a place has all of its names, those without a text too', async () => {
		const { folded } = await main(at('explore/15'));
		const names = folded.find((t) => t.startsWith(m.listed.placeNames));
		expect(names).toContain(locale === 'en' ? 'Upper Mill' : '上の水車小屋');
		expect(names).toContain(m.namelessLabel);
	});
	it('an item has the words that the game shows with it, and an inference as one', async () => {
		const { text } = await main(`/${locale}/items/2`);
		expect(text).toContain(m.search.kinds.shown_term);
		expect(text).not.toContain(m.listed.inferred);
		const inferred = changed((copy) => {
			(copy.entities.find((e) => e.id === '2') as WebItem).inferredFromGame = [{ what: 'one_stack', value: 40, seenOf: { state: 'resolved', ref: { type: 'item', id: '1' } } }];
		});
		expect((await main(`/${locale}/items/2`, inferred)).text).toContain(`${m.listed.inferred}: ${m.listed.limits.one_stack}: 40`);
	});
	it('the texts of an older release say nothing about events', async () => {
		const older = changed((copy) => {
			for (const e of copy.entities) if (e.type === 'announcement') for (const field of ['activity', 'scenario'] as const) delete (e as WebAnnouncement)[field];
		});
		expect((await main(at('news/19'), older)).status).toBe(200);
	});
});

it('the search finds goals and bounties by name', async () => {
	const found = await readSiteSearch(sampleSource, readSiteConditions(new URLSearchParams('q=sample+request')), 'en', { page: 1, release: null });
	expect(found!.results.map((r) => [r.ref.type, r.ref.id])).toEqual([['bounty', '63']]);
});
