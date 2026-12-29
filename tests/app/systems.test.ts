import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Component } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { legendOf, mergeRarities } from '../../src/lib/claims.ts';
import { CLAIM_REASONS, SURFACES, type ItemSystems, type Support, type Surface } from '../../src/lib/contracts/systems.ts';
import { VIEWS, type ViewId } from '../../src/lib/contracts/views.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { readPage, sampleSource } from '../../src/lib/server/read-model/read.ts';
import { sampleSystems } from '../../src/lib/server/read-model/sample-systems.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import {
	offeringRow,
	readWithSections
} from '../../src/lib/server/read-model/systems.ts';

const view = (id: ViewId) => VIEWS.find((v) => v.id === id)!;
const read = (id: ViewId, list: string | null = null, page = 1, locale: 'en' | 'ja' | 'de' = 'en') =>
	readWithSections(sampleSource, view(id), locale, page, list);
const section = async (...asked: Parameters<typeof read>) => {
	const { content } = await read(...asked);
	if (content?.kind !== 'section') throw new Error('not a section');
	return content;
};

describe('the lists of game systems', () => {
	it('stand beside what a view shows already, or in its place if that is nothing', async () => {
		const shown = async (id: ViewId, list: string | null = null) => {
			const { content, sections } = await read(id, list);
			return [content?.kind === 'section' ? content.section : content?.kind, sections.map((s) => s.key)];
		};
		expect(await shown('G07')).toEqual(['records', [null, 'resources', 'harvest']]);
		expect(await shown('G07', 'harvest')).toEqual(['harvest', [null, 'resources', 'harvest']]);
		expect(await shown('G08')).toEqual(['buildings', ['buildings', 'houses']]);
		expect(await shown('G09', 'offerings')).toEqual(['offerings', [null, 'roles', 'offerings']]);
		expect(await shown('G12')).toEqual(['emotes', ['emotes', 'chat_expressions']]);
		expect(await shown('G01')).toEqual(['not_connected', []]);
	});

	it('have no page behind the last one, and none under the name of another view', async () => {
		for (const [id, list, page] of [
			['G07', 'resources', 2],
			['G08', null, 2],
			['G08', 'resources', 1],
			['G07', 'other', 1],
			['G09', 'roles', 2]
		] as const)
			expect((await read(id, list, page)).content, `${id} ${list} ${page}`).toBeNull();
	});

	it('reach every row once', async () => {
		const ids = Array.from({ length: 7 }, (_, i) => String(100 + i));
		const source: PageSource = {
			...sampleSource,
			systemItems: async (system, offset, limit) => ({
				total: system === 'emote' ? ids.length : 0,
				rows: ids.slice(offset, offset + limit).map((id) => ({ id, systems: { emote: sampleSystems['1'].emote } as ItemSystems }))
			})
		};
		const seen: string[] = [];
		for (let page = 1; page <= 3; page++) {
			const { content } = await readWithSections(source, view('G12'), 'en', page, null, 3);
			if (content?.kind !== 'section' || content.section !== 'emotes') throw new Error('no emotes');
			expect(content.paging).toEqual({ page, pages: 3 });
			// Only the system that the list is about.
			expect(content.rows.every((r) => Object.keys(r.systems).join() === 'emote')).toBe(true);
			seen.push(...content.rows.map((r) => r.ref.id));
		}
		expect(seen).toEqual(ids);
	});

	it('count the recipients of an offering without naming them, and keep every state', async () => {
		const offering = sampleSystems['2'].offering![0]!;
		expect(offeringRow(offering)).toMatchObject({
			recipients: { state: 'confirmed_source', value: { count: 2 } },
			suitability: { state: 'confirmed_source', value: { minLevel: 4 } },
			contribution: { state: 'candidate' }
		});
		const none = { state: 'not_observed', value: null, reasons: ['no_recipient_in_config'] } as const;
		expect(offeringRow({ ...offering, recipients: { ...none, reasons: [...none.reasons] } }).recipients).toEqual(none);
		expect(JSON.stringify(await section('G09', 'offerings'))).not.toContain('Sample Neighbour');
	});

	it('never tell that something exists and is not published', async () => {
		expect(JSON.stringify(sampleSystems)).toContain('unavailable');
		for (const [id, list] of [['G07', 'resources'], ['G09', 'offerings'], ['G08', null], ['G12', null]] as const)
			expect(JSON.stringify(await section(id, list))).not.toContain('unavailable');
	});
});

describe('the words for a state', () => {
	it.each(['en', 'ja'] as const)('exist in %s for everything but what was simply read', (language) => {
		const m = MESSAGES[language].systems;
		const { confirmed_source, ...others } = m.state;
		expect(confirmed_source).toBe('');
		const words = Object.values(others);
		expect(words.every((w) => w.length > 0)).toBe(true);
		expect(new Set(words).size).toBe(words.length);
		for (const reason of CLAIM_REASONS) expect(m.reason[reason], reason).not.toBe('');
	});
	it('are translated completely', () => {
		const keys = (value: object): string[] =>
			Object.entries(value).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : [k]));
		expect(keys(MESSAGES.ja.systems)).toEqual(keys(MESSAGES.en.systems));
	});
});

describe('what a list says once', () => {
	const claim = (state: 'candidate' | 'confirmed_source' | 'not_observed', ...reasons: (typeof CLAIM_REASONS)[number][]) => ({ state, reasons });
	it('is what several rows share, and never a state with different explanations', () => {
		expect(legendOf([claim('candidate'), claim('candidate'), claim('confirmed_source'), null])).toEqual([claim('candidate')]);
		expect(legendOf([claim('candidate'), claim('confirmed_source')])).toEqual([]);
		expect(legendOf([claim('candidate'), claim('candidate', 'several_season_tags'), claim('not_observed'), claim('not_observed')])).toEqual([
			claim('not_observed')
		]);
	});
	it('joins a resource that differs in its rarity alone', () => {
		const read = { state: 'confirmed_source' as const, reasons: [] };
		const one = (rarity: number, season = 1) => ({
			settings: 1,
			classes: { ...read, value: [] },
			season: { ...read, value: [{ state: 'resolved' as const, label: season }] },
			rarity: { ...read, value: [{ state: 'resolved' as const, label: rarity }] }
		});
		const { resource, merged } = mergeRarities([one(7), one(8)]);
		expect(merged).toBe(true);
		expect(resource).toHaveLength(1);
		expect(resource[0]!.rarity!.value).toEqual([7, 8].map((label) => ({ state: 'resolved', label })));
		expect(mergeRarities([one(7), one(8, 2)]).merged).toBe(false);
		const candidate = { ...one(8), rarity: { ...one(8).rarity, state: 'candidate' as const } };
		expect(mergeRarities([one(7), candidate]).merged).toBe(false);
	});
});

describe('on the page', () => {
	let server: ViteDevServer;
	beforeAll(async () => {
		server = await createServer({
			configFile: false,
			logLevel: 'error',
			plugins: [svelte({ configFile: false })],
			appType: 'custom',
			optimizeDeps: { noDiscovery: true },
			server: { middlewareMode: true, hmr: false, ws: false, watch: null }
		});
	}, 60_000);
	afterAll(() => server.close());

	/** The words of a component as the server sends them: what is there without JavaScript. */
	async function words(name: string, props: Record<string, unknown>) {
		const { default: component } = (await server.ssrLoadModule(`/src/lib/components/${name}.svelte`)) as { default: Component };
		const { render } = (await server.ssrLoadModule('svelte/server')) as typeof import('svelte/server');
		const html = render(component, { props }).body;
		const text = html.replace(/<!--.*?-->/gs, '').replace(/<[^>]+>/g, ' ').replaceAll('&lt;', '<').replaceAll('&quot;', '"').replace(/\s+/g, ' ');
		return { html, text };
	}
	const contextOf = (texts: Parameters<typeof pageContext>[2], locale: 'en' | 'ja' | 'de' = 'en') =>
		pageContext(locale, messagesFor(locale).messages, texts);
	async function item(id: '1' | '2', locale: 'en' | 'ja' = 'en') {
		const content = await readPage(sampleSource, view('I02V'), id, locale);
		if (content?.kind !== 'entity' || content.entity.type !== 'item') throw new Error('not an item');
		return words('ItemSystems', { systems: content.entity.systems, page: contextOf(content.texts, locale) });
	}
	const m = MESSAGES.en.systems;

	it('a candidate and a conflict are called that', async () => {
		const { html, text } = await item('2');
		expect(text).toContain(`${m.state.conflict} ${m.reason.surface_tag_and_code_disagree}`);
		expect(text).toContain(m.disputed(m.surface.wall));
		expect(text).toContain(m.state.candidate);
		for (const [, state, inner] of html.matchAll(/data-state="(\w+)"[^>]*>([^<]*)</g)) expect(inner, state).not.toBe('');
		expect((await item('2', 'ja')).text).toContain(MESSAGES.ja.systems.state.conflict);
	});

	it.each(['en', 'ja'] as const)('that no file states how a mount moves is said in %s, and not that all are equal', async (language) => {
		const own = MESSAGES[language].systems;
		const { text } = await item('1', language);
		const said = [own.reason.no_movement_value_per_mount_in_files, own.movementOpen].join(own.space);
		expect(text).toContain(`${own.movement}: ${said}`);
		// The general caveat would come a second time, and say less.
		expect(text).not.toContain(`${own.reason.no_movement_value_per_mount_in_files}${own.space}${own.notNone}`);
		// An export without the field says nothing about it.
		const { movement, ...older } = sampleSystems['1'].mount![0]!;
		expect(movement!.value).toBeNull();
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, language);
		const shown = (await words('ItemSystems', { systems: { mount: [older] }, page })).text;
		expect(shown).toContain(own.titles.mount);
		for (const words of [`${own.movement}:`, own.movementOpen]) expect(shown).not.toContain(words);
	});

	it('a footprint is in cells, not verified, and not the size of the model', async () => {
		const { text } = await item('2');
		expect(text).toContain('Depth 0, width 3, height 2 (cells)');
		expect(text).toContain(m.axesInferred);
		expect(text).toContain('not the size of the model');
		const checked: ItemSystems = {
			footprint: {
				state: 'confirmed_observation',
				value: { axisBasis: 'checked_in_game', sizes: [{ depth: 1, width: 1, height: 1, settings: 1 }] },
				reasons: []
			}
		};
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const shown = (await words('ItemSystems', { systems: checked, page })).text;
		expect(shown).not.toContain(m.axesInferred);
		expect(shown).toContain(m.state.confirmed_observation);
	});

	it.each(['en', 'ja'] as const)('directions that were read in the client are called that, and shape and rotation stay open, in %s', async (locale) => {
		const own = MESSAGES[locale].systems;
		const read: ItemSystems = {
			footprint: { state: 'confirmed_source', value: { axisBasis: 'read_in_client', sizes: [{ depth: 2, width: 3, height: 1, settings: 1 }] }, reasons: [] }
		};
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, locale);
		const { text } = await words('ItemSystems', { systems: read, page });
		expect(text).toContain(own.cells(2, 3, 1));
		expect(text).toContain(own.axesRead);
		expect(text).toContain([own.notes.footprint, own.footprintOpen].join(own.space));
		for (const other of [own.footprintRead, own.axesInferred, own.state.confirmed_observation]) expect(text).not.toContain(other);
	});

	it.each(['en', 'ja'] as const)('shape and turning are said where they were read, for each size, in %s', async (locale) => {
		const own = MESSAGES[locale].systems;
		const size = { depth: 2, width: 3, height: 1, settings: 1 };
		const sizes = [{ ...size, turns: ['quarter_turns' as const] }, { ...size, depth: 1, turns: ['by_wall' as const] }];
		const read: ItemSystems = { footprint: { state: 'confirmed_source', value: { axisBasis: 'read_in_client', shape: 'box', sizes }, reasons: [] } };
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, locale);
		const { text } = await words('ItemSystems', { systems: read, page });
		expect(text).toContain(`${own.cells(2, 3, 1)} – ${own.turns.quarter_turns}`);
		expect(text).toContain(`${own.cells(1, 3, 1)} – ${own.turns.by_wall}`);
		expect(text).toContain([own.notes.footprint, own.footprintRead].join(own.space));
		expect(text).not.toContain(own.footprintOpen);
	});

	it.each(['en', 'ja'] as const)('what can hold a thing is said with its basis, and stays a candidate, in %s', async (locale) => {
		const own = MESSAGES[locale].systems;
		const s = own.support;
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, locale);
		const shown = async (surface: Surface, ...support: Support[]) =>
			(await words('ItemSystems', { systems: { placement: { state: 'candidate', reasons: [], value: [{ tags: [], surface, surfaceState: 'read_in_client', surfaceByTag: [], settings: support.length, support }] } }, page })).text;
		const any: Support = { ground: true, selected: null, enough: 'every_cell', holds: ['above', 'below'], settings: 1 };
		const table = await shown('ground', any);
		expect(table).toContain(`${s.title}: ${s.ground} / ${s.anyOnTop}`);
		expect(table).toContain(s.enough.every_cell);
		expect(table).toContain(`${s.holds}: ${s.sides.above} / ${s.sides.below}`);
		for (const said of [s.basis, own.state.candidate, own.clientSurface, own.placementOpen(false, false)]) expect(table).toContain(said);
		// It says now whether furniture can hold it, so that is open no longer.
		for (const other of [own.placementOpen(true, false), own.severalValues, s.noGround]) expect(table).not.toContain(other);
		const plants = [1, 2].map((n) => ({ things: [], tags: [{ role: 'all' as const, state: 'no_text' as const, label: n }] }));
		const plant = await shown('wall', { ground: false, selected: { allowed: plants, excluded: plants.slice(1) }, enough: 'one_cell', holds: [], settings: 1 });
		expect(plant).toContain(`${s.title}: ${s.selected}`);
		for (const said of [s.allowed, s.excluded, s.noGround, s.enough.one_cell, s.holdsNothing]) expect(plant).toContain(said);
		// How they belong together is known here.
		expect(plant).not.toContain(MESSAGES[locale].details.severalConditions);
		expect(await shown('wall', any, { ...any, ground: false })).toContain(own.severalValues);
	});

	it('a season is a classification, and a tool belongs to the place', async () => {
		const { text } = await item('1');
		expect(text).toContain('Season (classification): Sample kind');
		expect(text).toContain(m.notes.resource);
		expect(text).toContain(m.notes.harvestSource);
		expect(text).toContain(m.notStated);
	});

	it('raw numbers are not amounts, and nothing is added up', async () => {
		const { text } = await item('2');
		expect(text).toContain(m.raw(900));
		expect(text).not.toContain('×900');
		expect(text).toContain(m.progressPoints(70));
		// 30 + 70, 30 + 900, 70 + 900 and all of them.
		expect(text).not.toMatch(/\b(100|930|970|1000)\b/);
		const { content } = await read('G10');
		if (content?.kind !== 'records') throw new Error('no records');
		const festival = content.records[0];
		const shown = (await words('ProgressionList', { progressions: [festival], listed: true, page: contextOf(content.texts) })).text;
		expect(shown).toContain('Sample Lantern Night');
		expect(shown).toContain(m.festivalNote);
		expect(shown).toContain(m.raw(700));
		expect(shown).not.toContain('×700');
		// On the page for festivals the heading is the name alone.
		expect(shown).not.toContain(`${MESSAGES.en.progression}:`);
	});

	it('entries with the same name have a number', async () => {
		const emote = sampleSystems['1'].emote!;
		const rows = ['101', '102', '103', '104'].map((id) => ({ ref: { type: 'item' as const, id }, systems: { emote } }));
		const texts = [['101', 'Sample wave'], ['102', 'Sample wave'], ['103', 'Sample bow']].map(([id, text]) => ({
			ref: { type: 'item' as const, id: id! }, part: null, field: 'name' as const, text: text!, fallback: null
		}));
		const page = contextOf({ texts, templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const { text } = await words('SectionList', { content: { kind: 'section', section: 'emotes', rows, paging: { page: 1, pages: 1 } }, page });
		for (const id of ['101', '102']) expect(text).toContain(m.numberHere(id));
		// One without a name says only that.
		expect(text).toContain(MESSAGES.en.nameless);
		expect(text).not.toContain(m.numberHere('104'));
		expect(text).not.toContain(m.numberHere('103'));
	});

	it('shows the level that a text gives beside the one of the settings, on the page and in the list', async () => {
		const [offering] = sampleSystems['2'].offering!;
		const recipients = {
			state: 'candidate' as const,
			value: { kinds: [], recipients: [], stated: { who: 'friend' as const, level: 6 } },
			reasons: ['recipient_only_stated_in_a_text' as const, 'stated_level_differs_from_setting' as const]
		};
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const own = { ...offering!, recipients };
		const offerings = [{ ref: { type: 'item' as const, id: '101' }, variants: [offeringRow(own)] }];
		const alone = (await words('OfferingFacts', { offering: own, page })).text;
		const list = (await words('SectionList', { content: { kind: 'section', section: 'offerings', offerings, paging: { page: 1, pages: 1 } }, page })).text;
		for (const said of [m.statedFor.friend(6), m.minLevel(4)]) for (const text of [alone, list]) expect(text).toContain(said);
		// Which one holds is a matter of the page of the thing.
		expect(alone).toContain(m.reason.stated_level_differs_from_setting);
	});

	it('an offering to nobody that is stated has no count of 0', async () => {
		const [offering] = sampleSystems['2'].offering!;
		const none = { state: 'candidate' as const, value: { kinds: ['player' as const], count: 0 }, reasons: ['no_recipient_in_config' as const] };
		const offerings = [{ ref: { type: 'item' as const, id: '101' }, variants: [{ ...offeringRow(offering!), recipients: none }] }];
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const { text } = await words('SectionList', { content: { kind: 'section', section: 'offerings', offerings, paging: { page: 1, pages: 1 } }, page });
		expect(text).toContain(MESSAGES.en.places.guild.players);
		expect(text).not.toContain(m.recipientCount(0));
	});

	it.each(['en', 'ja'] as const)('the side on which the client places a thing is said, with what stays open, in %s', async (locale) => {
		const own = MESSAGES[locale].systems;
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, locale);
		const placed = async (...surfaces: Surface[]) => {
			const value = surfaces.map((surface) => ({ tags: [], surface, surfaceState: 'read_in_client' as const, surfaceByTag: ['wall' as const], settings: 1 }));
			return (await words('ItemSystems', { systems: { placement: { state: 'candidate', value, reasons: [] } }, page })).text;
		};
		for (const surface of SURFACES) {
			const text = await placed(surface);
			expect(text).toContain(`${own.surfaceLabel}: ${own.surface[surface]} (${own.surfaceState.read_in_client})`);
			// The doubt is about the tags, so it is before the side.
			expect(text.indexOf(own.state.candidate)).toBeLessThan(text.indexOf(own.surfaceLabel));
			expect(text.split(own.state.candidate)).toHaveLength(2);
			expect(text).toContain([own.clientSurface, own.placementOpen(surface === 'ground', false)].join(own.space));
			for (const other of [own.notes.placement, own.disputed(own.surface.wall), own.surfaceState.inferred]) expect(text).not.toContain(other);
		}
		// Of furniture, only for what stands.
		expect(own.placementOpen(false, true)).not.toMatch(/furniture|家具/);
		// Of tags, only for what has some.
		expect(own.placementOpen(true, false)).not.toMatch(/tag|タグ/);
		expect(own.placementOpen(true, true)).toMatch(/tag|タグ/);
		const two = await placed('air', 'ground');
		expect(two.split(own.clientSurface)).toHaveLength(2);
		expect(two).toContain(own.placementOpen(true, false));
	});

	it('placement and cells that do not apply for one reason are said once', async () => {
		const no = { state: 'not_applicable' as const, value: null, reasons: ['surface_material' as const] };
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const { text, html } = await words('ItemSystems', { systems: { placement: no, footprint: no }, page });
		expect(html.match(/<h2/g)).toHaveLength(1);
		expect(text.split(m.reason.surface_material)).toHaveLength(2);
		expect(text).not.toContain(m.notes.footprint);
	});

	it.each(['en', 'ja'] as const)('what the client does not let players place says so and has no side, in %s', async (locale) => {
		const own = MESSAGES[locale].systems;
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }, locale);
		const placement = { state: 'not_applicable' as const, value: null, reasons: ['not_placeable_in_client' as const] };
		const { text } = await words('ItemSystems', { systems: { placement }, page });
		expect(text).toContain(own.reason.not_placeable_in_client);
		for (const other of [own.surfaceLabel, own.clientSurface, own.notes.placement]) expect(text).not.toContain(other);
	});

	it.each(['en', 'ja', 'de'] as const)('a text with gaps is a template in %s', async (locale) => {
		const content = await section('G09', 'roles', 1, locale);
		const { text } = await words('SectionList', { content, page: contextOf(content.texts, locale) });
		const own = messagesFor(locale).messages.systems;
		expect(text).toContain(own.template);
		expect(text).toContain(`[ ${own.gap} ]`.replaceAll('[ ', '[').replaceAll(' ]', ']'));
		expect(text).not.toMatch(/[{}]/);
	});

	it.each([
		['G07', 'resources'],
		['G07', 'harvest'],
		['G08', 'buildings'],
		['G08', 'houses'],
		['G09', 'offerings'],
		['G12', 'emotes']
	] as const)('%s %s has a link for each row and headings without a gap', async (id, list) => {
		const content = await section(id, list);
		const { html } = await words('SectionList', { content, page: contextOf(content.texts) });
		const rows = 'rows' in content ? content.rows : content.section === 'offerings' ? content.offerings : [];
		for (const { ref } of rows) expect(html).toContain(`<a href="/en/items/${ref.id}"`);
		// The words for a part of an entry are no heading, which would come up for every entry.
		expect(html).not.toMatch(/<h4/);
		// The title of the list, and the names of cards; long lists of short rows have the first alone.
		const cards = list === 'buildings' || list === 'houses';
		// Offerings stand in groups by whom they are for.
		if (list !== 'offerings') expect(html.match(/<h\d/g)).toHaveLength(cards ? rows.length + 1 : 1);
		const levels = [...html.matchAll(/<h(\d)/g)].map((h) => Number(h[1]));
		// The page itself has the first level.
		levels.reduce((above, level) => (expect(level).toBeLessThanOrEqual(above + 1), level), 1);
	});

	it('an errand shows the values of its objectives, without a heading inside its entry', async () => {
		const errands = await readPage(sampleSource, view('G04'), null, 'en');
		const quest = await readPage(sampleSource, view('G03'), '5', 'en');
		if (errands?.kind !== 'errands' || quest?.kind !== 'entity' || quest.entity.type !== 'quest') throw new Error('no quests');
		const { objectives } = quest.entity;
		const lists = errands.lists.map((l) => ({ ...l, errands: l.errands.map((e) => ({ ...e, objectives })) }));
		const { html, text } = await words('Errands', { lists, page: contextOf(quest.texts) });
		expect(text).toContain('250 (unit not confirmed)');
		// How far the conditions go is said once for the page, not in every entry.
		expect(text.split(MESSAGES.en.objectiveOpen)).toHaveLength(2);
		expect(text.split(MESSAGES.en.objectiveNothing)).toHaveLength(2);
		const levels = [...html.matchAll(/<h(\d)/g)].map((h) => Number(h[1]));
		expect(Math.max(...levels)).toBe(3);
		expect(html).toMatch(/<p class="part">/);
		levels.reduce((above, level) => (expect(level).toBeLessThanOrEqual(above + 1), level), 1);
	});

	it('the lists of a view are links that say which one is open', async () => {
		const { sections } = await read('G07');
		const page = contextOf({ texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } });
		const { html } = await words('Sections', { sections, selected: 'harvest', view: 'G07', here: '/en/guide/crafting', page });
		expect(html).toMatch(/<nav aria-label="[^"]+"/);
		expect(html).toContain('href="/en/guide/crafting"');
		expect(html.match(/aria-current="page"/g)).toHaveLength(1);
		expect(html).toMatch(/href="\/en\/guide\/crafting\?list=harvest" aria-current="page"/);
	});
});
