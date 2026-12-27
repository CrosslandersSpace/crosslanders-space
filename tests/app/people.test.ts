/** Who speaks in a quest, on its page and on that of the person, and what older releases say about it. */
import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const { en } = MESSAGES;
/** What follows a heading, up to the next one. */
const below = (body: Element, title: string) => {
	const heading = elements(body, 'h2', 'h3').find((h) => textOf(h).startsWith(title));
	if (!heading) return null;
	const after = heading.parent!.children.slice(heading.parent!.children.indexOf(heading) + 1).filter((c): c is Element => 'name' in c);
	const end = after.findIndex((e) => /^h[23]$/.test(e.name));
	return after.slice(0, end < 0 ? undefined : end);
};
const changed = (change: (copy: WebProjection) => void): Reader => {
	const copy = structuredClone(sample);
	change(copy);
	const source = createMemorySource(copy);
	return { read: (use) => use(source), close: async () => {} };
};

describe('who speaks in a quest', () => {
	it('stands apart from who gives it, with a link and the number of those not known', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const m = MESSAGES[locale];
			const { body } = await openPage(`/${locale}/guide/tasks/4`);
			const part = below(body, m.people.speakers)!;
			expect(part.flatMap((e) => elements(e, 'a')).map((a) => a.attributes.href)).toEqual([`/${locale}/guide/people/3`]);
			expect(part.map(textOf)).toContain(m.people.speakersNote);
			expect(part.map(textOf)).toContain(m.people.unknownSpeakers(1));
		}
	});
	it('is found on the page of the person, not among the quests they give', async () => {
		const { body } = await openPage('/en/guide/people/3');
		const hrefs = (title: string) => below(body, title)!.flatMap((e) => elements(e, 'a')).map((a) => a.attributes.href);
		expect(hrefs(en.people.speaksIn)).toEqual(['/en/guide/tasks/4', '/en/guide/quests/85']);
		expect(hrefs(en.givenQuests)).not.toContain('/en/guide/quests/85');
	});
	it('that no language names is called so with the number, and one with a withheld name is not linked', async () => {
		const without = (withheld: boolean) =>
			changed((copy) => {
				copy.texts = copy.texts.filter((t) => t.ref.id !== '3');
				if (withheld) copy.entities.find((e) => e.type === 'character' && e.id === '3')!.nameWithheld = true;
			});
		const nameless = below((await openPage('/en/guide/quests/85', without(false))).body, en.people.speakers)!;
		expect(nameless.map(textOf).join(' ')).toContain(en.nameless('3'));
		expect(nameless.flatMap((e) => elements(e, 'a'))).toHaveLength(1);
		const withheld = below((await openPage('/en/guide/quests/85', without(true))).body, en.people.speakers)!;
		expect(withheld.map(textOf).join(' ')).not.toContain('3');
		expect(withheld.flatMap((e) => elements(e, 'a'))).toEqual([]);
	});
	it('has pages of its own beside the quests a person gives', async () => {
		const many = changed((copy) => {
			const quest = copy.entities.find((e) => e.type === 'quest' && e.id === '4')!;
			for (let i = 0; i < 120; i++) copy.entities.push({ ...structuredClone(quest), id: String(2000 + i) } as typeof quest);
		});
		const { body, status } = await openPage('/en/guide/people/3?list=in-speaker&page=2', many);
		expect(status).toBe(200);
		const paging = elements(body, 'nav').filter((n) => n.attributes.class === 'paging');
		expect(paging).toHaveLength(2);
		expect(new Set(paging.map((n) => n.attributes['aria-label'])).size).toBe(2);
		const here = paging.map((n) => elements(n).filter((e) => e.attributes['aria-current'] === 'page').map(textOf));
		expect(here.flat().map((t) => t[0]).sort()).toEqual(['1', '2']);
	});
	it('is not in an older release, which is not the same as nobody', async () => {
		const older = changed((copy) => {
			for (const e of copy.entities) {
				if (e.type === 'quest') delete e.speakers;
				if (e.type === 'character') delete e.speakersRead;
				if (e.type === 'progression') delete e.holders;
			}
		});
		expect(textOf((await openPage('/en/guide/quests/85', older)).body)).toContain(en.questMap.notInRelease(en.people.speakers));
		const person = textOf((await openPage('/en/guide/people/3', older)).body);
		expect(person).toContain(en.questMap.notInRelease(en.people.speaksIn));
		expect(person).toContain(en.questMap.notInRelease(en.people.holders));
		// Read, and nobody found.
		const nobody = textOf((await openPage('/en/guide/quests/86')).body);
		expect(nobody).not.toContain(en.questMap.notInRelease(en.people.speakers));
		expect(nobody).toMatch(new RegExp(`${en.nothingAbout('X').split('X')[0]}[^.]*${en.people.speakers}`));
	});
});

describe('who is named for a progression', () => {
	it('is said only if it is not its person', async () => {
		expect(textOf((await openPage('/en/guide/people/3')).body)).not.toContain(en.people.holders);
		const more = changed((copy) => {
			const p = copy.entities.find((e) => e.type === 'progression' && e.id === '8')!;
			if (p.type === 'progression') p.holders!.push({ state: 'resolved', ref: { type: 'item', id: '2' } }, { state: 'unavailable' }, { state: 'unresolved' });
		});
		const { body } = await openPage('/en/guide/people/3', more);
		const line = elements(body, 'p').find((p) => textOf(p).startsWith(en.people.holders))!;
		expect(elements(line, 'a').map((a) => a.attributes.href)).toEqual(['/en/items/2']);
		expect(textOf(line)).toContain(en.people.unknownHolders(2));
	});
});
