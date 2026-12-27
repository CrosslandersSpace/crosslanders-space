import type { LabelRef, Objective, Slot, Target, TextRow, WebCollection, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { given, item, landmark, names, NONE, pay, person, recipe, shop, silent, to, tutorial, use, world } from './guide.ts';

/*
 * The invented world with what a page could say twice: a material whose recipes are known, merchants with and without
 * a name, a hint that names its target, tags that share a name or have none, and collections inside each other.
 */

const of = (label: number, state: 'resolved' | 'no_text' = 'resolved'): LabelRef => ({ state, label });
/** What takes anything that meets the condition of the twine (120). */
export const twineLike: Slot = {
	kind: 'condition',
	tags: [{ role: 'all', ...of(3) }, { role: 'all', ...of(4) }],
	matches: [to('item', 120)],
	quantity: given(2)
};
const blank = { type: 'collection', categories: null, groups: null, members: null, items: null, rewards: null, grantCondition: 'not_given' } as const;
const set = (id: number, group: Target[], items: number[]): WebCollection => ({
	...blank, id: String(id), kind: 'set', categories: [to('collection', 900)], groups: group, items: items.map((i) => to('item', i)),
	rewards: [{ target: to('item', 108), quantity: given(1) }]
});
/** A category (900) with two groups, their sets, a set that belongs to no group, and one that the group does not name. */
export const collections: WebCollection[] = [
	set(920, [to('collection', 901)], [101]),
	set(921, [to('collection', 902)], [102, 103]),
	set(922, [to('collection', 902)], [104]),
	set(923, [], [106]),
	{ ...blank, id: '901', kind: 'group', categories: [to('collection', 900)], members: [to('collection', 920)] },
	{ ...blank, id: '902', kind: 'group', categories: [to('collection', 900)], members: [to('collection', 921), { state: 'unresolved' }] },
	{ ...blank, id: '900', kind: 'category', members: [to('collection', 902), to('collection', 901)] }
];
const message = (id: number, text: string, locale: 'en' | 'ja' = 'en'): TextRow => ({
	ref: { type: 'tutorial', id: String(id) }, part: { kind: 'message', position: 0 }, field: 'message_default', locale, text
});
const silentNumber = { state: 'not_given' } as const;
const gone = { settings: 1, nameState: 'confirmed_source' as const, appearance: null, acquisition: silent };

const quest = (id: number, objectives: Partial<Objective>[]): WebQuest => ({
	type: 'quest', id: String(id), questKind: 'side_quest', giver: NONE, acceptCondition: 'unknown', repeatRule: 'unknown', errandGroup: null,
	objectives: objectives.map((o, position) => ({
		position, stage: position, order: 0, kind: 'interact', target: NONE, targetTags: [], targetMatches: null, level: null, hintArgs: null, things: [], numbers: [], quantity: silentNumber, ...o
	})),
	completionRequires: [], progressions: [], rewards: []
});

export const reading: WebProjection = {
	...world,
	entities: [
		...world.entities,
		item(120, {
			uses: [
				use('craft', to('item', 121), { match: 'tags', quantity: given(2) }),
				use('craft', to('item', 122), { match: 'tags', quantity: given(2) }),
				use('craft', to('item', 123), { quantity: given(7) }),
				use('craft', to('item', 124), { match: 'tags', quantity: given(3) }),
				use('craft', to('item', 125), { quantity: given(4) }),
				use('craft', to('item', 126), { quantity: given(4) }),
				use('craft', to('item', 128), { quantity: given(9) })
			]
		}),
		...[121, 122, 123, 124, 125, 126, 127].map((id) => item(id)),
		item(128, { systems: { building: [{ settings: 1, nameState: 'confirmed_source', materials: { state: 'candidate', value: [[pay(120, given(9))]], reasons: [] }, placement: null }] } }),
		recipe(221, 121, [twineLike]),
		recipe(222, 122, [twineLike]),
		recipe(223, 123, [pay(120, given(7))]),
		recipe(225, 125, [pay(120, given(4))]),
		recipe(226, 126, [pay(120, given(4))]),
		// No use of the twine says anything of it.
		recipe(227, 127, [pay(120, given(1))]),
		item(131, { systems: { emote: [gone] } }),
		item(132, {
			classification: [of(71), of(72), of(73, 'no_text'), of(74, 'no_text'), of(1)].map((label) => ({ kind: 'decor_category' as const, label }))
		}),
		item(133),
		person(305, {
			giftXp: {
				state: 'confirmed_source',
				value: { base: [{ label: of(3), xp: 4 }, { label: of(4), xp: 7 }], favorite: [{ label: of(4), xp: 25 }, { label: of(1), xp: 30 }], likePercent: 40, dislikePercent: null },
				reasons: []
			}
		}),
		{
			type: 'quest', id: '520', questKind: 'side_quest', giver: NONE, acceptCondition: 'unknown', repeatRule: 'unknown', errandGroup: null,
			objectives: ([[1, []], [2, []], [1, [{ role: 'any', ...of(3) }]]] as const).map(([n, tags], position) => ({
				position, stage: position, order: 0, kind: 'harvest', target: to('item', 101), targetTags: [...tags], targetMatches: null, level: null,
				hintArgs: [{ state: 'resolved', basis: 'inferred', ref: { type: 'item', id: '101' } }], things: [], numbers: [], quantity: given(n)
			})),
			completionRequires: [], progressions: [], rewards: []
		},
		quest(530, [
			{ named: [{ as: 'counterpart', target: to('item', 133) }, { as: 'handed_out', target: to('item', 132) }, { as: 'handed_out', target: to('item', 121), listed: true }] },
			{ target: to('item', 122), quantity: given(1), named: [{ as: 'counterpart', target: { state: 'unresolved' } }, { as: 'handed_out', target: to('item', 122) }] },
			// Aimed at in the stage before: so only the second of the two is news to its page.
			{ kind: 'talk', target: to('character', 301), named: [{ as: 'counterpart', target: to('item', 122) }, { as: 'handed_out', target: { state: 'unavailable' } }] },
			{ things: [{ slot: 'item', subject: null, relation: 'is', target: to('item', 131) }], named: [{ as: 'counterpart', target: to('item', 131) }] },
			{ named: [{ as: 'handed_out', target: to('item', 132) }] }
		]),
		...[540, 541, 542, 543].map((id, i) => ({
			...quest(id, []),
			giver: i === 0 ? to('character', 301) : i === 1 ? to('character', 304) : NONE,
			specialActivity: { state: 'candidate' as const, value: { festival: to('progression', 404) }, reasons: ['festival_by_icon_dates_not_in_config' as const] }
		})),
		tutorial(803, ['default']),
		tutorial(804, ['default']),
		{ ...landmark(703), found: { state: 'candidate', value: { guidance: [to('tutorial', 803)], box: null, settings: null }, reasons: [] } },
		...collections
	],
	shops: [
		shop({ state: 'unresolved' }, [108], Array.from({ length: 90 }, () => [101, [pay(108, given(2))]])),
		shop(to('character', 304), [108], [[102, [pay(108, given(2))]]]),
		...world.shops,
		shop(to('character', 301), [109], Array.from({ length: 20 }, () => [103, [pay(109, given(2))]]))
	],
	texts: [
		...world.texts,
		...names('item', { 120: 'Pale twine', 121: 'Net', 122: 'Fish tray', 123: 'Rope ladder', 124: 'Kite', 125: 'Woven rug', 126: 'Woven rug', 127: 'Bowstring', 128: 'Rope bridge', 131: 'Slow nod', 132: 'Odd box', 133: 'Old gate' }),
		...names('collection', { 900: 'Shore finds', 901: 'Cold months', 902: 'Warm months', 920: 'Reeds', 921: 'Clays', 922: 'Benches', 923: 'Spades' }),
		...names('quest', { 520: 'More reeds', 530: 'Door and key', 540: 'One of many', 541: 'One of many', 542: 'One of many', 543: 'Alone' }),
		...names('landmark', { 703: 'Twine tower' }),
		message(803, 'Look around\nslowly before you climb, and hold on to the rail with both hands.'),
		message(803, '登る前にゆっくりと周りを見て、両手で手すりにつかまってください。それから上を向いて一歩ずつ進みましょう。', 'ja'),
	],
	templates: [
		...world.templates,
		...[0, 1, 2].map((position) => ({
			ref: { type: 'quest' as const, id: '520' }, part: { kind: 'objective' as const, position }, field: 'hint' as const, locale: 'en' as const, segments: ['Gather ', 0, ' now.']
		})),
		{ ref: { type: 'tutorial', id: '804' }, part: { kind: 'message', position: 0 }, field: 'message_default', locale: 'en', segments: ['Take ', null, ' along.'] }
	],
	labels: [...world.labels, { label: 71, locale: 'en', text: 'Gift' }, { label: 72, locale: 'en', text: 'Gift' }]
};
