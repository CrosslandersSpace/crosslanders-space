/** What the menu does not offer: decided, with a reason, and never out of reach. */
import { describe, expect, it } from 'vitest';
import { isInMenu, OFF_MENU } from '../../src/lib/contracts/menu.ts';
import { viewById, VIEWS } from '../../src/lib/contracts/views.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { newAddress } from '../../src/lib/server/old-address.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const LEFT_OUT = ['G13 tutorials', 'G13 settings', 'G11 signs', 'G12 chat_expressions', 'G15', 'C02', 'C03'];
const at = (o: (typeof OFF_MENU)[number], locale: string) => `/${locale}/${viewById(o.view).path}${o.list ? `?list=${o.list}` : ''}`;
const hrefs = (root: Element) => elements(root, 'a').map((a) => a.attributes.href!);
/** The menu of any page, and the part at its end. */
const menuOf = async (locale: string) => {
	const { body: root } = await openPage(`/${locale}/guide/economy`);
	const menu = elements(root, 'details').find((d) => (d.attributes.class ?? '').split(' ').includes('menu'))!;
	const rest = elements(menu, 'details')[0]!;
	return { rest, all: hrefs(menu), first: hrefs(menu).filter((h) => !hrefs(rest).includes(h)) };
};

describe('the menu', () => {
	it('leaves out exactly what was decided, each with a reason', () => {
		expect(OFF_MENU.map((o) => [o.view, ...(o.list ? [o.list] : [])].join(' '))).toEqual(LEFT_OUT);
		for (const { why } of OFF_MENU) expect(why.length).toBeGreaterThan(10);
	});
	it.each(['en', 'ja'] as const)('has every other view, and at its end under one heading what it leaves out, in %s', async (locale) => {
		const { rest, all, first } = await menuOf(locale);
		for (const v of VIEWS.filter((v) => v.entityId !== 'required')) expect((isInMenu(v) ? first : hrefs(rest)), v.id).toContain(`/${locale}/${v.path}`);
		expect(hrefs(rest)).toEqual(OFF_MENU.map((o) => at(o, locale)));
		expect(textOf(elements(rest, 'summary')[0]!)).toBe(MESSAGES[locale].places.rest);
		expect(new Set(all).size).toBe(all.length);
	});
	it('leads nowhere that does not answer', async () => {
		for (const o of OFF_MENU) expect((await openPage(at(o, 'en'))).status, at(o, 'en')).toBe(200);
	});
	it('a page with such a list leads there at its end, and not among its lists', async () => {
		const { body } = await openPage('/en/guide/help');
		const related = elements(body, 'nav').find((n) => n.attributes['aria-label'] === MESSAGES.en.filter.related)!;
		expect(hrefs(related)).toEqual(expect.arrayContaining(['/en/guide/help?list=tutorials', '/en/guide/help?list=settings']));
		const lists = elements(body, 'nav').find((n) => n.attributes['aria-label'] === MESSAGES.en.systems.nav);
		expect(lists ? hrefs(lists) : []).not.toContain('/en/guide/help?list=tutorials');
	});
	it('an address from before leads to the list that came first then', () => {
		expect(newAddress('G13', new URLSearchParams('page=3'))).toBe('guide/help?list=tutorials&page=3');
		expect(newAddress('G13', new URLSearchParams('kind=input:touch'))).toBe('guide/help?list=tutorials&kind=input%3Atouch');
		expect(newAddress('G11', new URLSearchParams('q=bay&page=2'))).toBe('guide/explore?list=landmarks&q=bay&page=2');
		for (const kept of ['', 'list=signs&page=2']) expect(newAddress('G11', new URLSearchParams(kept))).toBeNull();
	});
});

it('the board for photos says itself that nobody can send one yet', async () => {
	for (const locale of ['en', 'ja'] as const) {
		const { body, status } = await openPage(`/${locale}/gallery`);
		expect(status).toBe(200);
		expect(textOf(body)).toContain(MESSAGES[locale].places.photos.slice(0, 12));
		expect(textOf(body)).not.toContain(MESSAGES[locale].notConnected);
		expect(hrefs(body)).toContain(`/${locale}#island`);
	}
});
