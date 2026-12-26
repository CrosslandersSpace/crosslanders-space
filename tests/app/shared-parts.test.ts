import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Digits from '../../src/lib/components/Digits.svelte';
import EntityDetail from '../../src/lib/components/EntityDetail.svelte';
import GuidanceList from '../../src/lib/components/GuidanceList.svelte';
import ProgressionList from '../../src/lib/components/ProgressionList.svelte';
import Slots from '../../src/lib/components/Slots.svelte';
import { progressionAnchor } from '../../src/lib/contracts/links.ts';
import { sampleSystems } from '../../src/lib/server/read-model/sample-systems.ts';
import type { ItemSystems } from '../../src/lib/contracts/systems.ts';
import { viewById } from '../../src/lib/contracts/views.ts';
import type { Objective, Slot, Target, WebItem, WebProgression, WebQuest } from '../../src/lib/contracts/web.ts';
import { groupDigits, joinNameless, listsTwice, timesBefore } from '../../src/lib/display.ts';
import type { Hint } from '../../src/lib/hints.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { pageContext } from '../../src/lib/page-context.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { groupRelations } from '../../src/lib/server/read-model/lists.ts';
import type { PageTexts, QuestPage } from '../../src/lib/server/read-model/read.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { readWithSections } from '../../src/lib/server/read-model/systems.ts';
import { elements, readHtml, textOf } from '../fixtures/html.ts';

const m = MESSAGES.en;
const NO_TEXTS: PageTexts = { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [] };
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
		const [seen, read] = elements(html, 'span');
		expect([textOf(seen!), seen!.attributes['aria-hidden']]).toEqual(['12,000', 'true']);
		expect([textOf(read!), read!.attributes.class, read!.attributes['aria-hidden']]).toEqual(['12000', 'raw', undefined]);
		expect(textOf(html)).toBe('×12,00012000');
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
	});
	it('become one with their number only if nothing names what they lead to', () => {
		const rows = [
			{ via: { state: 'unresolved' } as Target, n: 1 },
			{ via: item('1'), n: 1 },
			{ via: { state: 'unresolved' } as Target, n: 1 },
			{ via: item('1'), n: 1 },
			{ via: { state: 'unresolved' } as Target, n: 2 },
			{ via: { state: 'unavailable' } as Target, n: 1 }
		];
		const joined = joinNameless(rows, 'via', (t) => (t.state === 'resolved' ? 'Lamp' : null));
		expect(joined.map((j) => [j.row.via.state, j.row.n, j.count])).toEqual([
			['unresolved', 1, 2],
			['resolved', 1, 1],
			['resolved', 1, 1],
			['unresolved', 2, 1],
			['unavailable', 1, 1]
		]);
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
		completionRequires: null,
		rewards
	});
	const hints: Hint[] = [
		{ complete: true, parts: [{ text: 'Bring ', fallback: null, inferred: false }, { text: 'Lamp', fallback: null, inferred: true }] },
		{ complete: true, parts: [{ text: 'Find ', fallback: null, inferred: false }, { text: 'Mill', fallback: null, inferred: true }] },
		{ complete: false, parts: [{ text: 'See ', fallback: null, inferred: false }, { gap: 'no_text' }] },
		{ complete: true, parts: [{ text: 'Go home.', fallback: null, inferred: false }] }
	];
	const all = hints.map((_, position) => ({ ...objective, position }));
	const words = (entity: QuestPage) =>
		textOf(show(EntityDetail, { entity, given: null, here: '/en/guide/quests/1', page: { ...page, hintOf: (_: unknown, o: Objective) => hints[o.position]! } }));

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
		expect(text).toContain(`${m.target}: ${m.gap.no_text}`);
	});
	it('says in one sentence what has no confirmed information, and what a reward listed twice is', () => {
		expect(words(quest([]))).toContain(m.nothingAbout([m.description, m.objectives, m.completion, m.rewards].join(', ')));
		const text = words(quest(all, [[entry('1'), entry('1')]]));
		expect(text).toContain(m.nothingAbout([m.description, m.completion].join(', ')));
		expect(times(text, m.listedTwice)).toBe(1);
	});
});

describe('the page of an item', () => {
	const lamp = sample.entities.find((e): e is WebItem => e.type === 'item' && e.id === '1')!;
	const words = (change: Partial<WebItem>) =>
		show(EntityDetail, { entity: groupRelations({ ...lamp, systems: undefined, ...change }, null, 1), given: null, here: '/en/items/1', page });
	const claim = (state: string, value: unknown, reasons: string[] = []) => ({ state, value, reasons });
	const mount = (acquisition: unknown) => ({ mount: [{ settings: 1, nameState: 'confirmed_source', appearance: null, acquisition }] }) as ItemSystems;

	it('says once how to get a mount, with how sure that is', () => {
		const none = textOf(words({ acquisition: [], systems: mount(claim('not_observed', null, ['no_acquisition_in_client_config'])) }));
		expect(times(none, m.systems.reason.no_acquisition_in_client_config)).toBe(1);
		expect(none).not.toContain(m.nothingAbout(m.acquisition));
		const way = { method: 'level_unlock', viaKind: 'progression', via: item('9'), quantity: { state: 'not_given' }, level: 4 } as const;
		const row = { ...way, match: 'not_given', costs: null } as const;
		const known = textOf(words({ acquisition: [row], systems: mount(claim('candidate', [way], ['reward_table_grantor_not_found'])) }));
		expect(times(known, `(${m.level} 4)`)).toBe(1);
		expect(known).toContain(m.systems.state.candidate);
		// A way that the list does not have stays with the mount.
		const other = textOf(words({ acquisition: [{ ...row, level: 5 }], systems: mount(claim('candidate', [way])) }));
		expect(other).toContain(`(${m.level} 4)`);
		expect(other).toContain(`(${m.level} 5)`);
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
		expect(textOf(words({ classification: [{ kind: 'rarity', label: { state: 'no_text' } }] }))).toContain(`${m.search.kinds.rarity}: ${m.gap.no_text}`);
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
	// Two without a name do not look like one.
	expect(new Set(elements(nav!, 'a').map(textOf)).size).toBe(3);
	for (const once of [m.pointsNote, m.systems.rawNote, m.unplaced]) expect(times(textOf(html), once), once).toBe(1);
	expect(times(textOf(html), `${m.questKind}: ${m.progressionKinds.unknown}`)).toBe(2);
});

describe('long lists', () => {
	const ids = Array.from({ length: 45 }, (_, i) => String(1000 + i));
	const [errand] = sample.entities.filter((e): e is WebQuest => e.type === 'quest' && e.errandGroup !== null);
	const [tutorial] = sample.entities.filter((e) => e.type === 'tutorial');
	const [lamp] = sample.entities.filter((e): e is WebItem => e.type === 'item');
	const source = createMemorySource({
		...sample,
		entities: [
			...ids.map((id): WebItem => ({ ...lamp!, id, systems: { building: sampleSystems['1'].building ?? [], emote: sampleSystems['1'].emote } as ItemSystems })),
			...ids.map((id) => ({ ...errand!, id: `2${id}` })),
			...ids.map((id) => ({ ...tutorial!, id: `3${id}` }))
		],
		// Every third one has no name.
		texts: ids.filter((_, i) => i % 3 > 0).map((id) => ({ ref: { type: 'item', id }, part: null, field: 'name', locale: 'en', text: `Item ${id}` }))
	});
	const pagesOf = async (view: 'G04' | 'G08' | 'G12' | 'G13') => {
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
	it.each([['G04', '2'], ['G08', ''], ['G13', '3']] as const)('have 20 entries on a page of %s, and each entry once', async (view, prefix) => {
		const pages = await pagesOf(view);
		expect(pages.map((p) => p.length)).toEqual([20, 20, 5]);
		expect(pages.flat()).toEqual(ids.map((id) => prefix + id));
	});
	it('have the emotes without a name at the end, in the order of the data', async () => {
		const pages = await pagesOf('G12');
		expect(pages.flat()).toEqual([...ids.filter((_, i) => i % 3 > 0), ...ids.filter((_, i) => i % 3 === 0)]);
	});
});
