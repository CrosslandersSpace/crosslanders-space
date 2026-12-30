/** Dyeing, numbers of gifts, texts about a state and candidates of a quest, on their pages. */
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { groupStateTexts } from '../../src/lib/state-texts.ts';
import { afterHeading, elements, foldOf, textOf, type Element } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const LOCALES = ['en', 'ja'] as const;
/** What follows a heading, up to the next one of the same or a higher rank. */
const below = (body: Element, title: string) => {
	const heading = elements(body, 'h2', 'h3').find((h) => textOf(h).startsWith(title))!;
	const after = afterHeading(heading);
	const end = after.findIndex((e) => /^h[1-3]$/.test(e.name) && e.name <= heading.name);
	return after.slice(0, end < 0 ? undefined : end);
};
const words = (part: Element[]) => part.map(textOf).join(' ').replace(/\s+/g, ' ');

describe.each(LOCALES)('in %s', (locale) => {
	const m = MESSAGES[locale];
	it('an item says which dyes it takes, and never that it takes none', async () => {
		const part = below((await openPage(`/${locale}/items/2`)).body, m.systems.titles.dye);
		const text = words(part);
		for (const said of [m.details.accepts, m.details.accent, m.details.part(3), m.details.partNote, m.details.first, m.namelessLabel]) expect(text).toContain(said);
		expect(text).toContain(`${m.systems.reason.tagged_no_dye}${m.systems.space}${m.details.dyeOpen}`);
		expect(text).toContain(m.role.no);
		expect(part.flatMap((e) => elements(e, 'a')).map((a) => a.attributes.href)).toContain(`/${locale}/items/1`);
	});
	it('a dye says what conditions ask for', async () => {
		expect(words(below((await openPage(`/${locale}/items/1`)).body, m.systems.titles.dye))).toContain(m.details.dyeTags);
	});
	it('a person has the numbers of the files, called a candidate and not worked out', async () => {
		const { body } = await openPage(`/${locale}/guide/people/3`);
		const text = words(below(body, m.details.giftXp));
		// One word beside it, and why in the fold at the end.
		expect(text).toContain(m.about.perhaps);
		expect(foldOf(body)).toContain(m.systems.state.candidate);
		expect(foldOf(body)).toContain(m.systems.reason.server_award_unverified);
		expect(text).toContain(m.details.giftXpNote);
		for (const number of ['7', '3', '90', '15 %', '-15 %']) expect(text).toContain(number);
	});
	it('a guild has the texts about its state, and says that they are not about now', async () => {
		const { body } = await openPage(`/${locale}/guide/guild`);
		for (const said of [m.details.stateTextsNote, m.systems.reason.selection_rule_not_in_config]) expect(foldOf(body)).toContain(said);
		const text = words(below(body, m.details.stateTexts));
		for (const said of [m.details.stateList(`1${m.search.between}3`), m.details.stateLevels(1, 2)]) expect(text).toContain(said);
	});
	it('a quest calls what is not proven a candidate, beside what is not confirmed', async () => {
		const { body } = await openPage(`/${locale}/guide/tasks/4`);
		const rows = elements(body, 'li').map((e) => textOf(e).replace(/\s+/g, ' '));
		for (const [title, open, reason] of [
			[m.acceptance, '', 'listed_by_progression_level_condition_unconfirmed'],
			[m.repeat, m.details.period.daily, 'name_label_only_repeat_rule_unconfirmed'],
			[m.details.refresh, m.details.refreshOpen, 'period_label_only_refresh_time_unknown']
		] as const) {
			const row = rows.find((r) => r.startsWith(`${title}:`) || r.startsWith(` ${title}:`))!;
			for (const said of [open, m.about.perhaps]) expect(row).toContain(said);
			// Why, once at the end, below what it is about.
			const end = textOf(elements(body, 'details').find((d) => 'data-about' in d.attributes)!).replace(/\s+/g, ' ');
			for (const said of [title, m.systems.state.candidate, m.systems.reason[reason]]) expect(end).toContain(said);
		}
		const recipes = words(below(body, m.details.recipes));
		expect(recipes).toContain(m.details.recipeUnknown);
		expect(recipes).toContain(m.about.perhaps);
		expect(textOf(elements(body, 'details').find((d) => 'data-about' in d.attributes)!)).toContain(m.systems.reason.recipe_reward_label_without_recipe_reference);
	});
	it('a dye leads to the items that have it at first, and an item to the quests with its recipe, as candidates', async () => {
		const dye = below((await openPage(`/${locale}/items/1`)).body, m.backlinks.default_dye);
		expect(dye.flatMap((e) => elements(e, 'a')).map((a) => a.attributes.href)).toEqual([`/${locale}/items/2`]);
		expect(words(dye)).not.toContain(m.systems.state.candidate);
		const quests = below((await openPage(`/${locale}/items/2`)).body, m.backlinks.recipe_unlock);
		expect(quests.flatMap((e) => elements(e, 'a')).map((a) => a.attributes.href)).toEqual([`/${locale}/guide/tasks/4`]);
		expect(words(quests)).toContain(m.systems.state.candidate);
	});
	it('a speaker has the word of the text beside the link', async () => {
		const text = words(below((await openPage(`/${locale}/guide/quests/85`)).body, m.people.speakers));
		expect(text).toContain(`${m.details.calledInText}: ${locale === 'en' ? 'Invented Voice' : '架空の声'}`);
		expect(text).toContain(m.details.calledNote);
	});
	it('one who is not known has that word too, and no link', async () => {
		const reader = changed((copy) => {
			const quest = copy.entities.find((e) => e.id === '85');
			if (quest?.type === 'quest') quest.speakers = [{ state: 'unresolved', words: [{ state: 'resolved', label: 3 }] }, { state: 'unresolved' }];
		});
		const part = below((await openPage(`/${locale}/guide/quests/85`, reader)).body, m.people.speakers);
		expect(words(part)).toContain(m.details.speakerUnknown);
		expect(words(part)).toContain(m.people.unknownSpeakers(1));
		expect(part.flatMap((e) => elements(e, 'a'))).toEqual([]);
	});
});

describe('without the fields', () => {
	it('the pages stay as they were', async () => {
		const reader = changed((copy) => {
			for (const e of copy.entities) {
				if (e.type === 'item') delete e.systems?.dye;
				if (e.type === 'character') delete e.giftXp;
				if (e.type === 'progression') delete e.stateTexts;
				if (e.type === 'quest') for (const f of ['recipeUnlocks', 'acceptCandidate', 'repeatWords', 'refreshWords'] as const) delete e[f];
			}
		});
		const { details, systems, questMap } = MESSAGES.en;
		for (const path of ['items/1', 'guide/people/3', 'guide/guild', 'guide/tasks/4']) {
			// A quest names its recipes only as something that this release does not say.
			const text = textOf((await openPage(`/en/${path}`, reader)).body).replace(questMap.notInRelease(details.recipes), '');
			for (const title of [`${systems.titles.dye} `, details.giftXp, details.stateTexts, details.recipes, details.refreshOpen]) expect(text).not.toContain(title);
		}
	});
});

it('texts of a state are put together only where they are the same and in a row', () => {
	const a = { state: 'resolved', label: 1 } as const;
	const b = { state: 'resolved', label: 2 } as const;
	const list = (...titles: (typeof a | typeof b)[]) => ({ levels: titles.map((title, level) => ({ level, title, body: null })) });
	expect(groupStateTexts([list(a, a, b, a), list(b), list(a, a, b, a)])).toEqual([
		{ numbers: [1, 3], levels: [{ from: 0, to: 1, title: a, body: null }, { from: 2, to: 2, title: b, body: null }, { from: 3, to: 3, title: a, body: null }] },
		{ numbers: [2], levels: [{ from: 0, to: 0, title: b, body: null }] }
	]);
});
it('the words are translated completely', () => {
	expect(Object.keys(MESSAGES.ja.details)).toEqual(Object.keys(MESSAGES.en.details));
});
