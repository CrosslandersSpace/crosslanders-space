/** What a character is, who else is in their quests, and how the game itself has placed furniture, on the pages. */
import { describe, expect, it } from 'vitest';
import type { WebCharacter } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { elements, foldOf, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const main = async (path: string, reader?: Parameters<typeof openPage>[1]) => {
	const { body } = await openPage(path, reader);
	return {
		text: textOf(body).replace(/\s+/g, ' '),
		fold: foldOf(body),
		hrefs: elements(body, 'a').map((a) => a.attributes.href),
		lines: elements(body, 'p', 'li').map((e) => textOf(e).replace(/\s+/g, ' ').trim())
	};
};
const person = (copy: { entities: { type: string; id: string }[] }) => copy.entities.find((e) => e.id === '3') as WebCharacter;
const to = (type: 'character' | 'quest', id: string) => ({ state: 'resolved', ref: { type, id } }) as const;
/** Twelve others, two of them with one name, speak in quest 4. */
const crowd = changed((copy) => {
	const ids = Array.from({ length: 12 }, (_, i) => String(3000 + i));
	const base = person(copy);
	copy.entities.push(...ids.map((id) => ({ ...base, id, relations: null, sameName: null, nature: null, progressions: [] })));
	copy.texts.push(...ids.map((id) => ({ ref: { type: 'character' as const, id }, part: null, field: 'name' as const, locale: 'en' as const, text: id > '3009' ? 'Other twin' : `Other ${id}` })));
	base.nature = { state: 'confirmed_source', value: 'person', reasons: [] };
	base.relations = [{ kind: 'speaks', others: ids.map((id) => ({ who: to('character', id), quests: [to('quest', '4')] })), withoutId: 0 }];
	base.sameName = null;
});

describe.each(['en', 'ja'] as const)('in %s', (locale) => {
	const m = MESSAGES[locale];
	const { reason, state, mark } = m.systems;
	const line = (lines: string[], title: string) => lines.find((l) => l.startsWith(`${title}:`)) ?? '';
	it('a character has what it is as a candidate, with the reason', async () => {
		const { text, lines, fold } = await main(`/${locale}/guide/people/3`);
		expect(line(lines, m.lore.nature)).toBe(`${m.lore.nature}: ${m.lore.natureOf.spirit} ${m.about.perhaps}`);
		expect(fold).toContain([state.candidate, reason.only_an_unexplained_tag_says_it].join(m.systems.space));
		for (const words of [m.lore.relation.speaks, m.lore.relationsNote, m.lore.withoutId(1), m.lore.sameName(2), reason.same_name_key_identity_not_stated]) expect(text).toContain(words);
		expect(text).not.toContain(m.lore.relation.aim);
	});
	it('others lead to their pages and to the quests, and a long list is folded', async () => {
		const { text, lines, hrefs } = await main(`/${locale}/guide/people/3`, crowd);
		expect(line(lines, m.lore.nature)).toContain(m.lore.byText);
		expect(line(lines, m.lore.nature)).not.toContain(state.candidate);
		expect(hrefs.filter((h) => h?.startsWith(`/${locale}/guide/people/30`))).toHaveLength(12);
		expect(text).toContain(m.more(2));
		expect(text).toContain(`${m.lore.relation.speaks} (12)`);
		expect(text).toContain(m.systems.numberHere('3011'));
		expect(text).not.toContain(m.systems.numberHere('3001'));
	});
	it('what an export leaves out is not said, and what an older one does not have is', async () => {
		const page = (change: (e: WebCharacter) => void) => main(`/${locale}/guide/people/3`, changed((copy) => change(person(copy))));
		const left = await page((e) => Object.assign(e, { nature: null, relations: null, sameName: null }));
		for (const words of [m.lore.nature, m.lore.relations]) expect(left.text).not.toContain(words);
		const older = await page((e) => {
			for (const field of ['nature', 'relations', 'sameName'] as const) delete e[field];
		});
		expect(older.text).toContain(m.questMap.notInRelease([m.lore.nature, m.lore.relations].join(m.search.between)));
	});
	it('furniture has what was seen in set pieces, and why that is no rule only once', async () => {
		const { text, lines } = await main(`/${locale}/items/2`);
		const s = m.systems;
		expect(line(lines, s.seenOnTitle)).toBe(`${s.seenOnTitle}: ${s.seenOn.furniture} 2${m.search.between}${s.seenOn.no_item} 3 ${[state.candidate, reason.seen_in_set_pieces_is_no_rule].join(s.space)}`);
		expect(line(lines, s.seenAsTitle)).toBe(`${s.seenAsTitle}: ${s.seenAs.as_given} 4${m.search.between}${s.seenAs.quarter_turn} 1 (${mark.candidate})`);
		expect(text.split(reason.seen_in_set_pieces_is_no_rule)).toHaveLength(2);
	});
});
