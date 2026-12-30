import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Digits from '../../src/lib/components/Digits.svelte';
import GuidanceList from '../../src/lib/components/GuidanceList.svelte';
import ProgressionList from '../../src/lib/components/ProgressionList.svelte';
import QuestScreen from '../../src/lib/components/QuestScreen.svelte';
import Slots from '../../src/lib/components/Slots.svelte';
import { progressionAnchor } from '../../src/lib/contracts/links.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { sampleSystems } from '../../src/lib/server/read-model/sample-systems.ts';
import type { ItemSystems } from '../../src/lib/contracts/systems.ts';
import { viewById } from '../../src/lib/contracts/views.ts';
import type { Objective, Slot, Target, WebItem, WebProgression, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { countSame, groupDigits, joinRows, joinShops, listMarks, listsTwice, once, timesBefore, withoutRecipes } from '../../src/lib/display.ts';
import type { Hint } from '../../src/lib/hints.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { groupRelations } from '../../src/lib/server/read-model/lists.ts';
import type { PageTexts, QuestPage } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { readWithSections } from '../../src/lib/server/read-model/systems.ts';
import { beforeDetails, elements, foldOf, readHtml, tabOf, textOf } from '../fixtures/html.ts';
import ItemParts from '../fixtures/ItemParts.svelte';
import { changed, openPage } from '../fixtures/pages.ts';

const m = MESSAGES.en;
const NO_TEXTS: PageTexts = { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } };
const page = pageContext('en', m, NO_TEXTS);
const times = (text: string, part: string) => text.split(part).length - 1;
const given = (value: number) => ({ state: 'given' as const, value });
const item = (id: string): Target => ({ state: 'resolved', ref: { type: 'item', id } });
const entry = (id: string, value = 1): Slot => ({ kind: 'target', target: item(id), conditional: false, tags: [], quantity: given(value) });
const show = (component: unknown, props: Record<string, unknown>) =>
	readHtml(render(component as typeof Digits, { props: props as { text: string; page: typeof page } }).body);

describe('large numbers', () => {
	const shown = (text: string, language: string) => groupDigits(text, language).map((p) => p.grouped ?? p.text).join('');
	it('are grouped as the language does it, and small ones stay', () => {
		expect(shown('×1000000', 'ja')).toBe('×1,000,000');
		expect(shown('×1000000', 'de')).toBe('×1.000.000');
		expect(shown('(game files: 1234.5)', 'en')).toBe('(game files: 1,234.5)');
		for (const text of ['×999', '×0', 'quantity not confirmed', '']) expect(shown(text, 'en')).toBe(text);
		// Too large to be exact: better plain than wrong.
		expect(shown('×99999999999999999999', 'en')).toBe('×99999999999999999999');
	});
	it('are there once for the eye and once, as in the data, for a screen reader', () => {
		const html = show(Digits, { text: '×12000', page });
		// The first one holds all of it together.
		const [, seen, read] = elements(html, 'span');
		expect([textOf(seen!), seen!.attributes['aria-hidden']]).toEqual(['12,000', 'true']);
		expect([textOf(read!), read!.attributes.class, read!.attributes['aria-hidden']]).toEqual(['12000', 'raw', undefined]);
		expect(textOf(html)).toBe('×12,00012000');
		expect(elements(show(Digits, { text: '×12', page }), 'span')).toEqual([]);
	});
});

describe('entries that are the same', () => {
	it('stay two in a list of rewards, and the second one has its number', () => {
		const slots = [entry('1'), entry('2'), entry('1'), entry('1', 2)];
		expect(slots.map((_, i) => timesBefore(slots, i))).toEqual([0, 0, 1, 0]);
		expect([listsTwice(slots), listsTwice(slots.slice(0, 2))]).toEqual([true, false]);
		const rows = elements(show(Slots, { slots, page }), 'li').map(textOf);
		expect(rows).toHaveLength(4);
		expect(rows.map((r) => r.includes(m.entryNumber(2)))).toEqual([false, false, true, false]);
		expect(once([entry('1'), entry('1'), entry('2')])).toEqual([entry('1'), entry('2')]);
	});
	it('a thing and its recipe are not the same reward twice', () => {
		const both = [[entry('1'), entry('1'), entry('2'), entry('2')]];
		const recipeOf = (id: string) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id } });
		expect(withoutRecipes(both, [recipeOf('1')])).toEqual([[entry('1'), entry('2'), entry('2')]]);
		expect(withoutRecipes([[entry('1')]], [recipeOf('1')])).toEqual([[entry('1')]]);
		expect(withoutRecipes(both, [])).toEqual(both);
	});
	it('become one with their number if they lead to the same thing or to nothing that is named', () => {
		const rows = [
			{ via: { state: 'unresolved' } as Target, n: 1 },
			{ via: item('1'), n: 1 },
			{ via: { state: 'unresolved' } as Target, n: 1 },
			{ via: item('1'), n: 1 },
			{ via: { state: 'unresolved' } as Target, n: 2 },
			{ via: { state: 'unavailable' } as Target, n: 1 }
		];
		const joined = joinRows(rows, 'via', (t) => (t.state === 'resolved' ? t.ref.id : null));
		// What is named comes first.
		expect(joined.map((j) => [j.row.via.state, j.row.n, j.count, j.twins])).toEqual([
			['resolved', 1, 2, []],
			['unresolved', 1, 2, []],
			['unresolved', 2, 1, []],
			['unavailable', 1, 1, []]
		]);
	});
	it('keep every one of several things with the same name', () => {
		const rows = [item('1'), item('2'), item('1'), item('3')].map((via, i) => ({ via, n: i === 3 ? 2 : 1 }));
		const joined = joinRows(rows, 'via', () => 'Sample');
		expect(joined.map((j) => [j.row.n, j.count, j.twins])).toEqual([
			[1, 1, [{ target: item('1'), count: 2 }, { target: item('2'), count: 1 }]],
			[2, 1, []]
		]);
	});
	it('are one card if they are merchants without a name and offer the same, and keep all their places', () => {
		const shop = (position: number, merchant: Target, coin = '1') => ({
			type: 'shop' as const, position, merchant, currencies: [item(coin)], stock: []
		});
		const open: Target = { state: 'unresolved' };
		const cards = joinShops([shop(0, open), shop(1, item('9')), shop(2, open), shop(3, item('9')), shop(4, open, '2'), shop(5, { state: 'not_given' })]);
		expect(cards.map((c) => c.places)).toEqual([[0, 2], [1], [3], [4], [5]]);
		// Two that are called the same and offer the same are one for a reader too, whoever they are.
		expect(joinShops([shop(1, item('9')), shop(3, item('8')), shop(4, item('8'), '2')], () => 'Same').map((c) => c.places)).toEqual([[1, 3], [4]]);
	});
	it('are counted as whole lists', () => {
		expect(countSame([[entry('1')], [entry('2')], [entry('1')]]).map((c) => c.count)).toEqual([2, 1]);
	});
});

describe('the page of a quest', () => {
	const objective: Objective = {
		position: 0,
		stage: 0,
		order: 0,
		kind: 'event',
		target: { state: 'not_given' },
		targetTags: null,
		targetMatches: null,
		hintArgs: null,
		things: [],
		numbers: [],
		level: null,
		quantity: { state: 'not_given' }
	};
	const quest = (objectives: Objective[], rewards: Slot[][] = []): QuestPage => ({
		...sample.entities.find((e): e is WebQuest => e.type === 'quest')!,
		objectives: objectives.map((goal) => ({ ...goal, matches: null })),
		connections: [],
		rewards,
		backlinks: [],
		shops: []
	});
	const hints: Hint[] = [
		{ complete: true, parts: [{ text: 'Bring ', fallback: null, inferred: false }, { text: 'Lamp', fallback: null, inferred: true }] },
		{ complete: true, parts: [{ text: 'Find ', fallback: null, inferred: false }, { text: 'Mill', fallback: null, inferred: true }] },
		{ complete: false, parts: [{ text: 'See ', fallback: null, inferred: false }, { gap: 'no_text' }] },
		{ complete: true, parts: [{ text: 'Go home.', fallback: null, inferred: false }] }
	];
	const all = hints.map((_, position) => ({ ...objective, position }));
	const words = (entity: QuestPage) =>
		textOf(show(QuestScreen, { entity, dialogues: [], title: 'Quest', back: { href: '/en/guide/quests', words: 'Quests' }, mine: createRawSnippet(() => ({ render: () => '<span></span>' })), here: '/en/guide/quests/1', page: { ...page, hintOf: (_: unknown, o: Objective) => hints[o.position]! } }));

	it('marks every inferred and every incomplete hint, and explains the marks once', () => {
		const text = words(quest(all));
		expect(text).toContain('Bring Lamp (inferred)');
		expect(text).toContain('Find Mill (inferred)');
		expect(text).toContain(`See [${m.gap.no_text}] (incomplete)`);
		expect(text).not.toContain('Go home. (');
		for (const once of [m.inferredHint, m.incompleteHint, m.objectiveNothing]) expect(times(text, once), once).toBe(1);
		expect(times(text, `(${m.objectiveNothingMark})`)).toBe(4);
		// Neither is known, so one phrase says it, and no title stands before nothing.
		expect(times(text, m.systems.aimUnknown)).toBe(4);
		expect(text).not.toContain(`${m.target}:`);
	});
	it('explains nothing that is not there', () => {
		const text = words(quest([{ ...all[3]!, kind: 'talk', things: null, numbers: null, target: item('1') }]));
		for (const never of [m.inferredHint, m.incompleteHint, m.objectiveNothing, m.objectiveOpen]) expect(text).not.toContain(never);
		expect(text).toContain(`${m.target}: ${m.nameless}`);
	});
	it('says in one sentence what has no confirmed information, and what a reward listed twice is', () => {
		const none = words(quest([]));
		expect(none).toContain(m.talk.quest.little);
		expect(none).toContain(m.questMap.noneInFiles([m.objectives, m.completion, m.rewards].join(', ')));
		const text = words(quest(all, [[entry('1'), entry('1')]]));
		expect(text).toContain(m.talk.quest.nothing);
		expect(text).toContain(m.questMap.noneInFiles(m.completion));
		expect(times(text, m.listedTwice)).toBe(1);
	});
});

describe('the page of an item', () => {
	const lamp = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '1')!;
	const words = (change: Partial<WebItem>) =>
		show(ItemParts, { entity: groupRelations({ ...lamp, systems: undefined, ...change }, null, 1), page });
	const claim = (state: string, value: unknown, reasons: string[] = []) => ({ state, value, reasons });
	const mount = (acquisition: unknown) => ({ mount: [{ settings: 1, nameState: 'confirmed_source', appearance: null, acquisition }] }) as ItemSystems;

	it('says once how to get a mount, with how sure that is', () => {
		const none = textOf(words({ acquisition: [], systems: mount(claim('not_observed', null, ['no_acquisition_in_client_config'])) }));
		expect(times(none, m.systems.reason.no_acquisition_in_client_config)).toBe(1);
		expect(none).not.toContain(m.nothingAbout(m.acquisition));
		const way = { method: 'level_unlock', viaKind: 'progression', via: item('9'), quantity: { state: 'not_given' }, level: 4 } as const;
		const row = { ...way, match: 'not_given', costs: null } as const;
		const known = words({ acquisition: [row], systems: mount(claim('candidate', [way], ['reward_table_grantor_not_found'])) });
		expect(times(beforeDetails(known), `${m.level} 4`)).toBe(1);
		expect(textOf(known)).not.toContain(`(${m.level} 4)`);
		expect(foldOf(known)).toContain(m.systems.state.candidate);
		// A way that the list does not have stays with the mount.
		const other = textOf(words({ acquisition: [{ ...row, level: 5 }], systems: mount(claim('candidate', [way])) }));
		expect(other).toContain(`(${m.level} 4)`);
		expect(other).toContain(`${m.level} 5`);
	});
	it('says once that no movement is stated, however many settings the mount has', () => {
		const movement = claim('not_observed', null, ['no_movement_value_per_mount_in_files']);
		const { mount: [one] } = mount(claim('not_observed', null, ['no_acquisition_in_client_config'])) as { mount: [object] };
		const text = textOf(words({ acquisition: [], systems: { mount: [{ ...one, movement }, { ...one, movement }] } as ItemSystems }));
		for (const once of [m.systems.reason.no_movement_value_per_mount_in_files, m.systems.movementOpen]) expect(times(text, once), once).toBe(1);
	});
	it('gives the preferences once if gifts and offering have the same, and both if not', () => {
		const suitability = claim('confirmed_source', { preferences: [{ recipient: item('9'), preferences: ['like'] }], minLevel: 3, maxLevel: null });
		const systems = { offering: [{ settings: 1, recipients: claim('unknown', null), suitability, cost: null, contribution: null }] } as unknown as ItemSystems;
		const gift = (preference: 'like' | 'dislike', match: 'not_given' | 'tags' = 'not_given') =>
			({ use: 'gift', match, target: item('9'), merchant: { state: 'not_given' }, quantity: { state: 'not_given' }, purchaseQuantity: { state: 'not_given' }, preference }) as const;
		const linksOf = (uses: WebItem['uses']) => elements(words({ systems, uses }), 'a').filter((a) => a.attributes.href === '#use-gift');
		expect(linksOf([gift('like')])).toHaveLength(1);
		expect(textOf(words({ systems, uses: [gift('like')] }))).toContain(m.systems.minLevel(3));
		for (const uses of [[gift('dislike')], [gift('like', 'tags')], [gift('like'), gift('dislike')], []]) expect(linksOf(uses)).toHaveLength(0);
	});
	it('gives each kind of classification its title', () => {
		expect(foldOf(words({ classification: [{ kind: 'rarity', label: { state: 'no_text' } }] }))).toContain(m.search.namelessCategories(1));
	});
});

it('a list of texts with gaps says once what a gap is', () => {
	const records = ['1', '2'].map((id) => ({ type: 'announcement', id, text: { state: 'confirmed_source', value: { title: true, description: true, button: false }, reasons: [] } }));
	const gap: Hint = { complete: false, parts: [{ text: 'Until ', fallback: null, inferred: false }, { gap: 'not_given' }] };
	const text = textOf(show(GuidanceList, { records, page: { ...page, templateOf: () => gap } }));
	expect(times(text, `[${m.systems.gap}]`)).toBe(2);
	expect(times(text, m.systems.template)).toBe(1);
	expect(textOf(show(GuidanceList, { records, page }))).not.toContain(m.systems.template);
});

it('a page of festivals begins with a link to each, and says once what holds for all', () => {
	const levels = [{ level: 1, points: given(4000), rewards: [entry('1', 5000)], unlocks: [], quests: [] }];
	const progression = (id: string, progressionKind: WebProgression['progressionKind']): WebProgression =>
		({ type: 'progression', id, progressionKind, character: { state: 'not_given' }, levels });
	const html = show(ProgressionList, { progressions: [progression('8', 'festival'), progression('9', 'unknown'), progression('10', 'unknown')], listed: true, page });
	const [nav] = elements(html, 'nav');
	expect(elements(nav!, 'a').map((a) => a.attributes.href)).toEqual(['8', '9', '10'].map((id) => `#${progressionAnchor(id)}`));
	expect(elements(html, 'h2').map((h) => h.attributes.id)).toEqual(['8', '9', '10'].map(progressionAnchor));
	// A number of ours says nothing to a player, so two without a name are called the same.
	expect(textOf(html)).not.toContain(m.systems.numberHere('9'));
	for (const once of [m.pointsNote, m.systems.rawNote, m.unplaced]) expect(times(textOf(html), once), once).toBe(1);
	expect(times(textOf(html), `${m.questKind}: ${m.progressionKinds.unknown}`)).toBe(2);
});

describe('long lists', () => {
	const ids = Array.from({ length: 45 }, (_, i) => String(1000 + i));
	const [errand] = sample.entities.filter((e): e is WebQuest => e.type === 'quest' && e.errandGroup !== null);
	const [tutorial] = sample.entities.filter((e) => e.type === 'tutorial');
	const [announcement] = sample.entities.filter((e) => e.type === 'announcement');
	const [lamp] = sample.entities.filter((e): e is WebItem => e.type === 'item');
	const source = createMemorySource({
		...sample,
		entities: [
			...ids.map((id): WebItem => ({ ...lamp!, id, systems: { building: sampleSystems['1'].building ?? [], emote: sampleSystems['1'].emote } as ItemSystems })),
			...ids.map((id) => ({ ...errand!, id: `2${id}` })),
			...ids.map((id) => ({ ...tutorial!, id: `3${id}` })),
			...ids.map((id) => ({ ...announcement!, id: `4${id}` }))
		],
		// Every third one has no name.
		texts: ids.filter((_, i) => i % 3 > 0).map((id) => ({ ref: { type: 'item', id }, part: null, field: 'name', locale: 'en', text: `Item ${id}` }))
	});
	const pagesOf = async (view: 'G04' | 'G08' | 'G12' | 'G13' | 'G15') => {
		const pages: string[][] = [];
		for (let n = 1; ; n++) {
			const { content } = await readWithSections(source, viewById(view), 'ja', n, null);
			if (!content) return pages;
			pages.push(
				content.kind === 'errands'
					? content.lists.flatMap((l) => l.errands.map((e) => e.ref.id))
					: content.kind !== 'section'
						? []
						: 'rows' in content
							? content.rows.map((r) => r.ref.id)
							: 'records' in content
								? content.records.map((r) => r.id)
								: []
			);
		}
	};
	it.each([['G04', '2'], ['G08', ''], ['G13', '3'], ['G15', '4']] as const)('have 20 entries on a page of %s, and each entry once', async (view, prefix) => {
		const pages = await pagesOf(view);
		expect(pages.map((p) => p.length)).toEqual([20, 20, 5]);
		expect(pages.flat()).toEqual(ids.map((id) => prefix + id));
	});
	it('have the emotes without a name at the end, in the order of the data', async () => {
		const pages = await pagesOf('G12');
		expect(pages.flat()).toEqual([...ids.filter((_, i) => i % 3 > 0), ...ids.filter((_, i) => i % 3 === 0)]);
	});
});

describe('a list of things that several entries share', () => {
	const costs = (ids: string[], label = 1): Slot[] => [
		{ kind: 'condition', tags: [{ role: 'all', state: 'resolved', label }], matches: ids.map(item), quantity: given(2) }
	];
	const [long, other] = [['1', '2', '3'], ['4', '5']];
	it('has a number, and only its first entry shows it', () => {
		const choice: Slot = { kind: 'choice', options: 2, items: other!.map(item), quantity: given(1) };
		const marks = listMarks([costs(long!), [entry('1'), choice], costs(long!, 2), costs(other!), costs(['6', '7']), costs(['1']), costs(['1']), costs([])]);
		expect(marks).toEqual([
			[{ number: 1, first: true }],
			[null, { number: 2, first: true }],
			[{ number: 1, first: false }],
			[{ number: 2, first: false }],
			[null],
			[null],
			[null],
			[null]
		]);
	});
	it('is on the page of an item once, and the others lead to it', () => {
		const lamp = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '1')!;
		const via = (id: string) => ({ method: 'buy', viaKind: 'merchant', via: { state: 'resolved', ref: { type: 'character', id } }, match: 'not_given', level: null, quantity: given(1), costs: costs(long!) }) as const;
		const named = { ...page, nameOf: (ref: { id: string }) => `Name ${ref.id}`, wordOf: (ref: { id: string }) => ({ text: `Name ${ref.id}`, fallback: null }) };
		const entity = groupRelations({ ...lamp, systems: undefined, seenInGame: undefined, moreSources: null, moreUses: null, acquisition: ['7', '8', '9'].map(via), uses: [] }, null, 1);
		const html = show(ItemParts, { entity, page: named });
		expect(elements(html, 'a').filter((a) => a.attributes.href === '/en/items/2')).toHaveLength(1);
		expect(elements(html, 'details').filter((d) => d.attributes.id === 'list-1')).toHaveLength(1);
		expect(elements(html, 'a').filter((a) => a.attributes.href === '#list-1').map((a) => a.attributes['data-group'] !== undefined)).toEqual([true, true]);
		// What each of them costs stays with it.
		expect(times(textOf(tabOf(html, 'get')!), '×2')).toBe(3);
	});
});

it('festivals with many levels wait to be opened below a heading that stays, unless there is only one', () => {
	const festival = (id: string, count: number) =>
		({
			type: 'progression', id, progressionKind: 'festival', character: { state: 'not_given' },
			levels: Array.from({ length: count }, (_, i) => ({ level: i + 1, points: given(1), rewards: null, unlocks: [], quests: [] }))
		}) as WebProgression;
	const html = show(ProgressionList, { progressions: [festival('8', 6), festival('9', 5)], listed: true, page });
	const [closed, ...more] = elements(html, 'details');
	expect([more.length, closed!.attributes.open, elements(closed!, 'h2').length]).toEqual([0, undefined, 0]);
	expect(textOf(elements(closed!, 'summary')[0]!)).toBe(m.levels(6));
	expect(textOf(closed!)).toContain(`${m.level} 6`);
	expect(elements(show(ProgressionList, { progressions: [festival('8', 6)], listed: true, page }), 'details')).toHaveLength(0);
});

describe('what names a thing on another page', () => {
	const to = (type: 'item' | 'character' | 'quest' | 'progression', id: string): Target => ({ state: 'resolved', ref: { type, id } });
	const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.id === '5')!;
	const goal = { ...quest.objectives[0]!, things: [], target: { state: 'not_given' } } as Objective;
	const kindsOf = (entities: WebProjection['entities'], key: string) => {
		const rows = referencesOf(entities).filter((r) => `${r.to.type}|${r.to.id}` === key);
		return [...Map.groupBy(rows, (r) => r.kind)].map(([kind, some]) => [kind, some.map((r) => r.from.id)]);
	};
	it('is each record once, and nothing that the page has already', () => {
		const at = (id: string, change: Partial<Objective>, giver: Target = { state: 'not_given' }) => ({ ...quest, id, giver, objectives: [{ ...goal, ...change }, { ...goal, ...change }] });
		const song = (target: Target) => ({ things: [{ slot: 'song', subject: null, relation: 'is', target }] }) as Partial<Objective>;
		const entities = [
			at('20', { target: to('character', '3') }),
			at('21', { target: to('character', '3') }, to('character', '3')),
			at('22', { target: to('item', '1') }),
			at('23', song(to('item', '1'))),
			at('24', { target: { state: 'unresolved' } }),
			at('26', { target: to('progression', '10') }),
			{ ...at('25', {}), completionRequires: [{ stage: 0, target: to('quest', '20'), conditional: false, tags: null, quantity: given(1) }] }
		];
		expect(kindsOf(entities, 'character|3')).toEqual([['quest', ['20']]]);
		// That a quest aims at an item is one of the uses of the item.
		expect(kindsOf(entities, 'item|1')).toEqual([['quest', ['23']]]);
		expect(kindsOf(entities, 'quest|20')).toEqual([['completion', ['25']]]);
		expect(kindsOf(entities, 'quest|25')).toEqual([]);
		expect(kindsOf(entities, 'progression|10')).toEqual([['quest', ['26']]]);
	});
	it('is what selling gives and what a recipe takes, with the condition that applies', () => {
		const lamp = sample.entities.find((e): e is WebItem => e.type === 'item')!;
		const recipe = sample.entities.find((e) => e.type === 'recipe')!;
		const tags = [{ role: 'all' as const, state: 'resolved' as const, label: 1 }];
		const any: Slot = { kind: 'condition', tags, matches: ['50', '51', '52'].map(item), quantity: given(1) };
		const partly: Slot = { ...entry('51'), conditional: true, tags } as Slot;
		const choice: Slot = { kind: 'choice', options: 4, items: [item('53'), { state: 'unresolved' }], quantity: given(1) };
		const entities = [
			{ ...lamp, id: '60', systems: undefined, sell: [[entry('50')], [entry('50', 2), { ...entry('51'), conditional: true } as Slot]] },
			// The most direct naming counts, wherever it stands.
			{ ...recipe, id: '61', options: [{ ...recipe.options[0]!, costs: [any, partly, choice] }, { ...recipe.options[0]!, costs: [entry('50')] }] }
		];
		expect(referencesOf(entities).map((r) => [r.kind, r.from.id, r.to.id, r.condition])).toEqual([
			['sale', '60', '50', null],
			['recipe', '61', '50', null],
			['recipe', '61', '51', { kind: 'target', tags }],
			['recipe', '61', '53', { kind: 'choice', options: 4 }],
			['recipe', '61', '52', { kind: 'condition', tags }]
		]);
	});
	it('is what is built with it, once for each building, with the most direct naming', () => {
		const lamp = sample.entities.find((e): e is WebItem => e.type === 'item')!;
		const tags = [{ role: 'all' as const, state: 'resolved' as const, label: 1 }];
		const any: Slot = { kind: 'condition', tags, matches: ['50', '51'].map(item), quantity: given(1) };
		const built = (id: string, state: 'confirmed_source' | 'candidate', ...options: Slot[][]): WebItem => ({
			...lamp, id, sell: [], systems: { building: [{ settings: 1, nameState: 'confirmed_source', placement: null, materials: { state, value: options, reasons: [] } }] }
		});
		const without: WebItem = { ...lamp, id: '64', sell: [], systems: { building: [{ settings: 1, nameState: 'confirmed_source', placement: null, materials: null }] } };
		const entities = [built('62', 'confirmed_source', [any], [entry('50', 6), entry('50')]), built('63', 'candidate', [entry('50')]), without];
		expect(referencesOf(entities).map((r) => [r.kind, r.from.id, r.to.id, r.state, r.condition])).toEqual([
			['building', '62', '50', 'confirmed_source', null],
			['building', '62', '51', 'confirmed_source', { kind: 'condition', tags }],
			['building', '63', '50', 'candidate', null]
		]);
	});
	it('says the condition of each recipe, and what that means once', () => {
		const lamp = groupRelations({ ...sample.entities.find((e): e is WebItem => e.type === 'item')!, systems: undefined }, null, 1)!;
		const tags = [{ role: 'all' as const, state: 'resolved' as const, label: 1 }];
		const conditions = [null, { kind: 'condition' as const, tags }, { kind: 'condition' as const, tags: null }, { kind: 'target' as const, tags }, { kind: 'choice' as const, options: 4 }];
		const rows = conditions.map((condition, i) => ({ ref: { type: 'recipe' as const, id: String(70 + i) }, state: null, condition, page: null }));
		const known = {
			...page,
			wordOf: ({ id }: { id: string }) => ({ text: `Recipe ${id}`, fallback: null }),
			nameOf: ({ id }: { id: string }) => `Recipe ${id}`,
			labelOf: () => ({ text: 'Wood', fallback: null })
		};
		const shown = (some: typeof rows) => {
			const backlinks = [{ key: 'in-recipe', kind: 'recipe' as const, total: some.length, rows: some, paging: { page: 1, pages: 1 } }];
			return show(ItemParts, { entity: { ...lamp, backlinks }, page: known });
		};
		const html = shown(rows);
		expect(times(textOf(html), m.recipeConditions)).toBe(1);
		const lines = elements(html, 'li').map(textOf).filter((t) => t.includes('Recipe 7'));
		expect(lines).toHaveLength(5);
		expect(lines[0]).not.toMatch(/Wood|condition|one of/);
		expect(lines[1]).toContain('Wood');
		expect(lines[2]).toContain(m.condition);
		expect([lines[3]!.includes(m.conditional), lines[3]!.includes('Wood')]).toEqual([true, true]);
		expect(lines[4]).toContain(m.amongOptions(4));
		expect(textOf(shown(rows.slice(0, 1)))).not.toContain(m.recipeConditions);
	});
	it('are the quests of a progression, below its levels', () => {
		const progression = sample.entities.find((e): e is WebProgression => e.type === 'progression')!;
		const known = { ...page, wordOf: ({ id }: { id: string }) => ({ text: `Name ${id}`, fallback: null }), nameOf: ({ id }: { id: string }) => `Name ${id}` };
		const html = show(ProgressionList, { progressions: [{ ...progression, aims: [to('quest', '5')] }], listed: true, page: known });
		expect(elements(html, 'h3').map(textOf)).toEqual([m.backlinks.quest]);
		expect(elements(html, 'a').map((a) => a.attributes.href)).toContain('/en/guide/quests/5');
		expect(textOf(show(ProgressionList, { progressions: [progression], listed: true, page: known }))).not.toContain(m.backlinks.quest);
	});
	it('is linked, also where it has no page of its own', async () => {
		const linksOf = async (address: string) => elements((await openPage(address)).body, 'a').map((a) => a.attributes.href ?? '');
		const lists = (await linksOf('/en/items/1')).filter((href) => /#(shop|collection)-/.test(href));
		expect(lists).toContain('/en/items/collection#collection-6');
		const shops = (await linksOf('/en/guide/people/3')).filter((href) => href.includes('?shop='));
		expect(shops).toEqual(['/en/guide/economy?shop=0']);
		for (const href of lists) {
			const [address, id] = href.split('#');
			const { body } = await openPage(address!);
			expect(elements(body, 'h2').filter((h) => h.attributes.id === id), href).toHaveLength(1);
		}
		expect(await linksOf('/en/guide/quests/5')).toContain('/en/guide/tasks/4');
	});
	it('says how sure it is, and has what has no name in the list', () => {
		const lamp = groupRelations({ ...sample.entities.find((e): e is WebItem => e.type === 'item')!, systems: undefined, tradeMarks: null, cooperation: null, moreSources: null, moreUses: null }, null, 1)!;
		const rows = ['10', '11', '12'].map((id) => ({ ref: { type: 'tournament' as const, id }, state: 'candidate' as const, condition: null, page: null }));
		const backlinks = [{ key: 'in-tournament', kind: 'tournament' as const, total: 3, rows, paging: { page: 1, pages: 1 } }];
		const wordOf = ({ id }: { id: string }) => (id === '12' ? page.wordOf({ type: 'tournament', id }) : { text: 'Cup', fallback: null });
		const known = { ...page, wordOf };
		const html = show(ItemParts, { entity: { ...lamp, backlinks }, page: known });
		const text = textOf(html);
		// For all three together, in the list.
		expect(elements(html, 'p', 'span').filter((e) => e.attributes['data-state'] === 'candidate').map(textOf).filter((t) => t === m.systems.state.candidate)).toHaveLength(1);
		expect(times(text, m.nameless)).toBe(1);
		// Two with one name do not look like one listed twice.
		expect(times(text, `Cup (${m.screen.other(2)})`)).toBe(1);
	});
});

describe('how an emote plays', () => {
	const motionPersonsOf = MESSAGES.en.systems.motionPersons;
	it('is told with the lengths of the files, and that nobody checked them in the game', async () => {
		const { body } = await openPage('/en/items/1');
		const said = elements(body, 'p').map((p) => textOf(p).replace(/\s+/g, ' ').trim());
		expect(said).toContain('Animation: repeats – start 1.5 s / repeated part 4.33 s');
		expect(said).toContain('The lengths are those in the game files. They were not checked in the game.');
		expect(said).toContain(MESSAGES.en.systems.notes.mount);
	});
	it('has the number of participants and the music only where the files state them', async () => {
		const said = async (address: string, change?: (p: WebProjection) => void) =>
			elements((await openPage(address, change && changed(change))).body, 'p').map((p) => textOf(p).replace(/\s+/g, ' ').trim());
		const silent = (p: WebProjection) => {
			for (const e of p.entities) if (e.type === 'item') for (const { motion } of e.systems?.emote ?? []) { delete motion?.persons; delete motion?.music; }
		};
		for (const locale of ['en', 'ja'] as const) {
			const { motionPersons, motionMusic } = MESSAGES[locale].systems;
			const page = await said(`/${locale}/items/1`);
			expect(page).toContain(motionPersons(2));
			expect(page).toContain(motionMusic);
			expect((await said(`/${locale}/items/1`, silent)).filter((p) => p === motionMusic || /参加人数|participant/.test(p))).toEqual([]);
		}
		expect(motionPersonsOf(1)).toBe('The game files list 1 participant for it.');
	});
});
