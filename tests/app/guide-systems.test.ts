import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { GROUPS } from '../../src/lib/filters.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { landmark, names, world } from '../fixtures/guide.ts';
import { follow, hrefs, openMain, PROMISES, words } from '../fixtures/guide-pages.ts';
import { elements, textOf, type Element } from '../fixtures/html.ts';

const m = MESSAGES.en;
/** What a list links to after it was narrowed: the names of its entries. */
const entries = async (address: string, projection?: WebProjection) =>
	elements(await openMain(address, projection), 'a').filter((a) => /\/\d+(\?|$)/.test(a.attributes.href!)).map(textOf);
const optionsOf = (root: Element) => elements(root, 'option').map((o) => o.attributes.value!);
/** No list can be narrowed by time, by what is there now, or by what a visitor has. */
const noPresence = (root: Element) => expect(optionsOf(root).join(' ')).not.toMatch(/now|current|running|open|period|owned|date|near/i);

describe('G08 homes and building', () => {
	it('finds a building by name, kind and material, and keeps a possible material apart', async () => {
		const found = async (query: string) => elements(await openMain(`/en/guide/living?list=buildings&${query}`), 'ul').filter((u) => u.attributes['data-look'] === 'tiles').flatMap((u) => elements(u, 'li')).map((l) => textOf(elements(l, 'a')[0]!));
		expect(await found('q=hut')).toEqual(['Reed hut']);
		expect(await found('q=reed&by=material')).toEqual(['Reed hut']);
		expect(await found('q=clay&by=material')).toEqual([]);
		expect(await found('q=clay&by=material_condition')).toEqual(['Reed hut']);
		expect(await found('kind=decor_category:seats')).toEqual(['Reed hut']);
	});
	it('suggests only names that find something in this list in the same way, and leaves out the marks', async () => {
		const near = async (query: string) => {
			const page = await openMain(`/en/guide/living?list=buildings&${query}`);
			const list = elements(page, 'ul').find((u) => u.attributes['aria-labelledby'] === 'near');
			if (list) expect(words(page)).toContain(m.search.nearNote);
			return list ? elements(list, 'a').map((a) => [textOf(a), a.attributes.href]) : [];
		};
		const here = '/en/guide/living?list=buildings';
		expect(await near('q=reed+hta&kind=decor_category:seats')).toEqual([['Reed hut', `${here}&q=Reed+hut&by=name#found`]]);
		// A person of another list, and a material by the way in which nothing is built with it.
		expect(await near('q=raed&by=material')).not.toEqual([]);
		for (const [text] of await near('q=raed&by=material')) expect(await near(`q=${text}&by=material`)).toEqual([]);
		expect(await near('q=olad')).toEqual([]);
		expect(await near('q=caly&by=material')).toEqual([]);
		expect((await near('q=caly&by=material_condition')).length).toBeGreaterThan(0);
		// Written right, and only not found with this mark.
		expect(await near('q=hut&kind=decor_category:tables')).toEqual([]);
	});
	it('I02V-T: the page of a material leads to what is built with it, and says when it only meets a condition', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const { backlinks, buildingConditions } = MESSAGES[locale];
			for (const [id, only] of [['101', false], ['102', true]] as const) {
				const page = await openMain(`/${locale}/items/${id}`);
				expect(words(page)).toContain(backlinks.building);
				expect(hrefs(page)).toContain(`/${locale}/items/111`);
				expect(words(page).includes(buildingConditions), id).toBe(only);
			}
			// What nothing is known about gives no link, and neither does the price of a house.
			for (const id of ['108', '112']) expect(words(await openMain(`/${locale}/items/${id}`))).not.toContain(backlinks.building);
		}
	});
	it('leads from a theme to its things, by what the release calls it, and to what it can be planned with', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const page = await openMain(`/${locale}/guide/living`);
			const nav = elements(page, 'nav').find((n) => n.attributes['aria-labelledby'] === 'themes')!;
			const links = elements(nav, 'a');
			expect(links.length).toBeGreaterThan(0);
			for (const link of links) {
				expect(link.attributes.href).toMatch(new RegExp(`^/${locale}/items\\?category=decor_(category|style|utility|size)%3A[^&]+#found$`));
				// It finds something: a theme is never a word of ours.
				const found = await openMain(link.attributes.href!.split('#')[0]!);
				expect(hrefs(found).some((h) => new RegExp(`^/${locale}/items/\\d+`).test(h)), link.attributes.href).toBe(true);
			}
			expect(hrefs(page)).toContain(`/${locale}/items/studio`);
		}
		// Only there: another list of the guide has none.
		expect(words(await openMain('/en/guide/crafting'))).not.toContain(m.boards.themes);
	});
	it('G08-T: a number of the game files says what it is of, and is no limit on a plot', async () => {
		const [house] = hrefs(await openMain('/en/guide/living?list=houses')).filter((h) => /^\/en\/items\/\d/.test(h));
		expect(words(await openMain(house!))).toContain(`${m.systems.houseNumber}: 2`);
		const building = words(await openMain('/en/items/111'));
		expect(building).toContain(m.item.limitOpen);
		expect(building).toContain(m.systems.surfaceState.not_read);
	});
	it('G08-T: where nothing is known about placing it, nobody calls it free to place', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const page = await openMain(`/${locale}/guide/living?list=buildings`);
			expect(words(page)).toContain(MESSAGES[locale].systems.notes.building);
			expect(words(page)).not.toMatch(/anywhere|freely|自由に/i);
			expect(words(await openMain(`/${locale}/items/112`))).toContain(MESSAGES[locale].systems.state.not_observed);
		}
	});
	it('G08-T: the page shows and links, and offers nothing to build with', async () => {
		const page = await openMain('/en/guide/living?list=buildings');
		// The only form is the one that narrows the list.
		expect(elements(page, 'form').map((f) => f.attributes.method)).toEqual(['get']);
		expect(hrefs(page).map((h) => h.split('?')[0])).toEqual(expect.arrayContaining(['/en/items/111']));
		// What it takes is a picture on the tile, and a link on the screen of the thing.
		expect(hrefs(await openMain('/en/items/111')).map((h) => h.split('?')[0])).toContain('/en/items/101');
	});
});

describe('G09 guilds and offerings', () => {
	it('finds an offering by name, by its recipient and by the kind of recipient', async () => {
		expect(await entries('/en/guide/guild?list=offerings&q=ring')).toEqual(['Woven ring']);
		expect(await entries('/en/guide/guild?list=offerings&q=olda&by=recipient')).toEqual(['Woven ring']);
		expect(await entries('/en/guide/guild?list=offerings&kind=recipient_kind:beacon')).toEqual(['Small flame']);
	});
	it('G09-T: what is defined is not what is there now, and an open amount gives no shortage', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale].systems;
			const page = await openMain(`/${locale}/guide/guild?list=offerings`);
			expect(words(page)).toContain(t.notes.offering);
			expect(words(page)).toContain(t.contributionUnit);
			expect(words(page)).not.toMatch(/%|\bmissing\b|still needed|\d+ ?\/ ?\d+|不足|あと\d/);
			expect(elements(page, 'progress').length + elements(page, 'meter').length).toBe(0);
			expect(words(await openMain(`/${locale}/items/118`))).toContain(t.silent([t.offeringCost, t.contribution].join(MESSAGES[locale].search.between)));
		}
	});
	it('leads to the item, from there to the person and back to the list', async () => {
		const list = '/en/guide/guild?list=offerings&q=ring&by=name';
		const ring = await openMain(follow(await openMain(list), 'Woven ring'));
		expect(follow(ring, m.filter.back('Guilds and offerings'))).toBe(list);
		expect(hrefs(await openMain(follow(ring, 'Olda')))).toContain('/en/items/117');
	});
});

describe('G10 activities, festivals and tournaments', () => {
	it('finds a tournament by its name and by a reward', async () => {
		const found = (query: string) => entries(`/en/guide/activities?list=tournaments&${query}`);
		expect(await found('q=parade')).toContain('Reed parade');
		// The one thing that a contest takes stands in its card by its name, as a link.
		expect(await found('q=lamp&by=reward')).toEqual(['Reed parade', 'Marsh reed']);
		expect(await found('q=lamp&by=reward_condition')).toEqual(['Clay contest', 'Red clay']);
	});
	it('G10-T: what is defined for good is no round that is held, and nothing is called running', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale];
			const festivals = await openMain(`/${locale}/guide/activities`);
			expect(words(festivals)).toContain(t.systems.festivalNote);
			const tournaments = await openMain(`/${locale}/guide/activities?list=tournaments`);
			expect(words(tournaments)).toContain(t.guidance.tournaments);
			for (const page of [festivals, tournaments]) {
				expect(words(page)).not.toMatch(PROMISES);
				noPresence(page);
			}
			expect(words(await openMain(`/${locale}/guide/activities/601`))).toContain(t.guidance.schedule);
		}
	});
	it('G10-T: ranks are those of a reward, and the site ranks nobody', async () => {
		const page = await openMain('/en/guide/activities/601');
		expect(words(page)).toContain(m.guidance.tournaments);
		expect(elements(page, 'table')).toEqual([]);
		expect(words(page)).toContain(m.guidance.placeKind.rank(1));
	});
	it('leads to rewards and news', async () => {
		expect(hrefs(await openMain('/en/guide/activities/601'))).toContain('/en/items/103');
		expect(hrefs(await openMain('/en/guide/activities'))).toContain('/en/guide/news');
		expect(hrefs(await openMain('/en/items/103'))).toContain('/en/guide/activities/601');
	});
});

describe('G11 exploring and travel', () => {
	it('finds a place by its name in any language, and has the ways to travel beside it', async () => {
		expect(await entries('/en/guide/explore?list=landmarks&q=pier')).toEqual(['Heron pier']);
		expect(await entries('/en/guide/explore?list=landmarks&q=桟橋')).toEqual(['Heron pier']);
		// Why it is there: the page shows another name.
		expect(words(await openMain('/en/guide/explore?list=landmarks&q=桟橋'))).toContain(m.search.foundAs('日本語'));
		expect(words(await openMain('/en/guide/explore?list=landmarks&q=pier'))).not.toContain(m.filter.foreign(1));
		expect(await entries('/en/guide/explore?list=mounts')).toEqual(['Dapple goat']);
		expect(follow(await openMain('/en/items/114'), m.filter.toList(m.systems.sections.mounts))).toBe('/en/guide/explore?list=mounts');
	});
	it('G11-T: a place whose position is not known has its page and says so', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale].guidance;
			const page = words(await openMain(`/${locale}/guide/explore/702`));
			expect(page).toContain('Old weir');
			expect(page).toContain(t.notRead([t.location, t.discovery, t.facilities].join(MESSAGES[locale].search.between)));
		}
	});
	it('G11-T: there is no map and nothing that moves a player, and no page says otherwise', async () => {
		for (const address of ['/en/guide/explore', '/en/guide/explore/701', '/en/guide/explore?list=mounts']) {
			const page = await openMain(address);
			expect(elements(page, 'svg').filter((s) => s.attributes['aria-hidden'] !== 'true').length + elements(page, 'canvas').length).toBe(0);
			expect(words(page)).not.toMatch(/\bmap\b|teleport|travel here|km\/h/i);
		}
	});
});

describe('G12 social and emotes', () => {
	it('finds an emote by name and by how it is got', async () => {
		expect(await entries('/en/guide/social?q=bow')).toContain('Slow bow');
		const unlocked = await entries('/en/guide/social?kind=method:level_unlock');
		expect(unlocked).toContain('Slow bow');
		expect(unlocked).not.toContain('Quick hop');
	});
	it('narrows them to those for several people, and offers no mark for what the files do not state', async () => {
		expect(await entries('/en/guide/social?kind=emote_kind:several')).toEqual(['Quick hop']);
		const page = await openMain('/en/guide/social');
		expect(words(page)).toContain(m.places.persons(3));
		expect(optionsOf(page)).toContain('emote_kind:several');
		expect(optionsOf(page)).not.toContain('emote_kind:music');
		expect(words(await openMain('/en/guide/social?kind=emote_kind:music'))).toContain(m.search.ignored);
	});
	it('G12-T: nothing is said about giving things away or being friends without a source', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const page = await openMain(`/${locale}/guide/social`);
			expect(words(page)).not.toMatch(/trad(e|ing)|tradable|friend(s)? (is|are) (needed|required)|譲渡(でき|可)|交換(でき|可)/i);
			expect(words(page)).toContain(MESSAGES[locale].systems.basis);
		}
	});
	it('G12-T: the page has no place to offer a trade or to chat', async () => {
		const page = await openMain('/en/guide/social');
		expect(elements(page, 'form').map((f) => f.attributes.method)).toEqual(['get']);
		expect(elements(page, 'textarea')).toEqual([]);
	});
});

describe('G13 controls and settings', () => {
	it('finds tutorials by what the game is played with, and has no field for a name they do not have', async () => {
		expect(await entries('/en/guide/help?list=tutorials&kind=input:touch')).toEqual([m.guidance.tutorialNamed('Tilt the stick to walk.')]);
		expect(await entries('/en/guide/help?list=tutorials&kind=input:default')).toEqual([m.guidance.tutorialNamed('Rest when you are tired.')]);
		const page = await openMain('/en/guide/help?list=tutorials');
		expect(elements(page, 'input').filter((i) => i.attributes.name === 'q')).toEqual([]);
		expect(words(await openMain('/en/guide/help?list=tutorials&q=walk'))).toContain(m.search.ignored);
	});
	it('G13-T: without a known device no button is claimed', async () => {
		for (const locale of ['en', 'ja'] as const) {
			const t = MESSAGES[locale].guidance;
			const page = words(await openMain(`/${locale}/guide/help/801`));
			expect(page).toContain(t.button);
			expect(page).toContain(`${t.input.gamepad} Tilt the stick to walk.`);
			expect(page).toContain(`${t.input.touch} Swipe to walk.`);
			expect(page).not.toContain(`${t.input.keyboard} `);
		}
	});
	it('G13-T: no period, price or region of a trial or a membership is promised, and no setting can be changed', async () => {
		const page = await openMain('/en/guide/help');
		expect(words(page)).not.toMatch(/member|trial|\$|€|price|free until/i);
		expect(elements(page, 'form').map((f) => f.attributes.method)).toEqual(['get']);
	});
});

describe('G15 news and updates', () => {
	it('G15-T: a stored text is no post, and has no beginning and no end', async () => {
		for (const locale of ['en', 'ja'] as const) {
			for (const address of ['/guide/news', '/guide/news/901']) {
				const page = await openMain(`/${locale}${address}`);
				expect(words(page)).toContain(MESSAGES[locale].guidance.announcements);
				expect(elements(page, 'time')).toEqual([]);
				expect(words(page).replace(MESSAGES[locale].guidance.announcements, '')).not.toMatch(PROMISES);
				noPresence(page);
			}
		}
	});
	it('G15-T: a text of the client is never called official', async () => {
		const page = words(await openMain('/en/guide/news/901')).replace(m.guidance.announcements, '');
		expect(page).toContain('Come and see the herons.');
		expect(page).not.toMatch(/official/i);
	});
});

describe('the narrowed lists', () => {
	it('keep their order and lead through all pages without a gap or a repeat', async () => {
		const ids = Array.from({ length: 120 }, (_, i) => 1101 + i);
		const many: WebProjection = {
			...world,
			entities: [...world.entities, ...ids.map(landmark)],
			texts: [...world.texts, ...names('landmark', Object.fromEntries(ids.map((id) => [id, `Bay ${id}`])))]
		};
		const seen = [];
		for (const page of [1, 2, 3]) seen.push(...(await entries(`/en/guide/explore?list=landmarks&q=bay&page=${page}`, many)).filter((n) => n.startsWith('Bay')));
		expect(seen).toHaveLength(120);
		expect(new Set(seen).size).toBe(120);
	});
	it('know no mark for a time or for what a player has', () => {
		expect(GROUPS.join(' ')).not.toMatch(/time|date|period|owned|now/);
	});
});
