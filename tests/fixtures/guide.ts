import type { Acquisition, EntityRef, EntityType, ItemUse, LabelRef, Objective, Quantity, Slot, Target, TextRow, WebCharacter, WebItem, WebProgression, WebProjection, WebQuest, WebRecipe, WebShop } from '../../src/lib/contracts/web.ts';
import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { Claim, Gained, Offering, WebGuildRole } from '../../src/lib/contracts/systems.ts';
import type { Input, WebAnnouncement, WebLandmark, WebTournament, WebTutorial } from '../../src/lib/contracts/guidance.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';

/*
 * A small invented world for the acceptance tests of the guide pages. It has what the sentences of the
 * specification are about: things named and things that only meet a condition, and gaps of every kind.
 */

export const to = (type: EntityType, id: number): Target => ({ state: 'resolved', ref: { type, id: String(id) } });
export const given = (value: number): Quantity => ({ state: 'given', value });
export const NONE = { state: 'not_given' } as const;
export const pay = (id: number, quantity: Quantity = NONE): Slot => ({ kind: 'target', target: to('item', id), conditional: false, tags: [], quantity });
const label = (n: number): LabelRef => ({ state: 'resolved', label: n });
/** Anything of the label, which these items meet. */
export const anyOf = (n: number, ids: number[], quantity: Quantity = NONE): Slot => ({
	kind: 'condition',
	tags: [{ role: 'any', state: 'resolved', label: n }],
	matches: ids.map((id) => to('item', id)),
	quantity
});

export const item = (id: number, more: Partial<WebItem> = {}): WebItem => ({
	type: 'item', id: String(id), maxStack: NONE, classification: [], acquisition: [], sell: [], uses: [], ...more
});
export const recipe = (id: number, output: number, costs: Slot[], more: Partial<WebRecipe> = {}): WebRecipe => ({
	type: 'recipe', id: String(id), output: to('item', output), outputQuantity: NONE, options: [{ option: 0, station: NONE, costs }], ...more
});
export const person = (id: number, more: Partial<WebCharacter> = {}): WebCharacter => ({
	type: 'character', id: String(id), giftAccept: null, gifts: null, progressions: [], ...more
});
export const errand = (id: number, list: number | null, more: Partial<WebQuest> = {}): WebQuest => ({
	type: 'quest', id: String(id), questKind: 'errand', giver: NONE, acceptCondition: 'unknown', repeatRule: 'unknown',
	errandGroup: list === null ? null : label(list), objectives: [], completionRequires: [], progressions: [], rewards: [], ...more
});
export const shop = (merchant: Target, currencies: number[], stock: [offer: number, costs: Slot[], quantity?: Quantity][]): WebShop => ({
	type: 'shop', merchant, currencies: currencies.map((id) => to('item', id)),
	stock: stock.map(([offer, costs, quantity = NONE]) => ({ target: to('item', offer), option: 0, quantity, costs }))
});
export const way = (method: Acquisition['method'], via: Target, more: Partial<Acquisition> = {}): Acquisition => ({
	method, viaKind: 'not_given', via, match: 'not_given', level: null, quantity: NONE, costs: null, ...more
});
export const use = (kind: ItemUse['use'], target: Target, more: Partial<ItemUse> = {}): ItemUse => ({
	use: kind, match: 'item', target, merchant: NONE, quantity: NONE, purchaseQuantity: NONE, preference: 'not_given', ...more
});
export const names = (type: EntityType, all: Record<number, string | [en: string, ja: string]>): TextRow[] =>
	Object.entries(all).flatMap(([id, name]) =>
		(Array.isArray(name) ? name : [name]).map((text, i) => ({ ref: { type, id } as EntityRef, part: null, field: 'name' as const, locale: (i ? 'ja' : 'en') as Locale, text }))
	);

export const readerOf = (projection: WebProjection): Reader => {
	const source = createMemorySource(projection);
	return { read: (use) => use(source), close: async () => {} };
};

const goal = (position: number, kind: Objective['kind'], more: Partial<Objective>): Objective => ({
	position, stage: position, order: 0, kind, target: NONE, targetTags: [], targetMatches: null, hintArgs: null, things: [], numbers: [], level: null, quantity: NONE, ...more
});
const kind = (n: number) => ({ kind: 'decor_category' as const, label: label(n) });
/** `nameless`: it also has a class that the game has no word for. */
const resource = (family: number, season: number, nameless = false) => ({
	resource: [{
		settings: 1,
		classes: { state: 'confirmed_source' as const, value: [
				{ group: 'family' as const, state: 'resolved' as const, label: family },
				...(nameless ? [{ group: 'family' as const, state: 'no_text' as const }] : [])
			], reasons: [] },
		season: { state: 'candidate' as const, value: [label(season)], reasons: [] },
		rarity: null
	}]
});

const sure = <T>(value: T): Claim<T> => ({ state: 'confirmed_source', value, reasons: [] });
const likely = <T>(value: T): Claim<T> => ({ state: 'candidate', value, reasons: [] });
export const silent: Claim<never> = { state: 'not_observed', value: null, reasons: [] };
const gained = (acquisition: Gained['acquisition']): Gained[] => [{ settings: 1, nameState: 'confirmed_source', appearance: null, acquisition }];
const offering = (kinds: ('beacon' | 'npc' | 'spirit')[], recipients: Target[], more: Partial<Offering[number]> = {}): Offering => [
	{ settings: 1, recipients: sure({ kinds, recipients }), suitability: null, cost: silent, contribution: silent, ...more }
];
export const landmark = (id: number): WebLandmark => ({
	type: 'landmark', id: String(id), nameState: 'confirmed_source', location: 'not_read', discovery: 'not_read', facilities: 'not_read'
});
export const tournament = (id: number, entry: Slot, rewards: Slot[]): WebTournament => ({
	type: 'tournament', id: String(id), nameState: 'confirmed_source', described: false, entry: likely(entry),
	rewards: likely([{ placeKind: 'rank', number: 1, rewards }]), sameTitle: [], schedule: 'not_read', limits: 'not_read', playerRequirements: 'not_read'
});
export const tutorial = (id: number, inputs: Input[]): WebTutorial => ({
	type: 'tutorial', id: String(id), texts: likely([{ step: 0, messages: [{ position: 0, inputs }] }]), hint: silent, conditions: silent,
	inputKinds: 'inferred_from_key_names', playerGroup: 'not_given'
});
export const announcement = (id: number): WebAnnouncement => ({
	type: 'announcement', id: String(id), text: sure({ title: true, description: true, button: false }), origin: 'client_definition',
	region: 'not_given', period: 'not_given', currentlyShown: 'not_given'
});
const role: WebGuildRole = { type: 'guild_role', id: '1001', role: sure({ name: true, description: false, permissions: false }) };
const messages = (id: number, all: Partial<Record<Input, string>>): TextRow[] =>
	Object.entries(all).map(([input, text]) => ({ ref: { type: 'tutorial', id: String(id) }, part: { kind: 'message', position: 0 }, field: `message_${input as Input}`, locale: 'en', text }));

/*
 * Reed (101) and clay (102) are materials, 103 is a lamp, 104 a bench, 105 has no name, 106 a spade, 107 a mound.
 * The recipes of the lamp and the bench name each other's product.
 */
export const world: WebProjection = {
	release: { gameVersion: '9.9' },
	entities: [
		item(101, {
			maxStack: given(50),
			systems: resource(4, 5),
			acquisition: [way('buy', { state: 'unresolved' }, { costs: [pay(108, given(1))] })],
			sell: [[pay(108, given(3))], [pay(109, given(1))]],
			uses: [
				use('quest', to('quest', 502), { quantity: given(6) }),
				use('craft', to('item', 103), { quantity: given(4) }),
				use('craft', to('item', 104), { match: 'tags', quantity: given(5) }),
				use('gift', to('character', 301), { match: 'tags', preference: 'like' })
			]
		}),
		item(102, {
			systems: resource(3, 5, true),
			uses: [
				use('quest', to('quest', 503), { match: 'tags' }),
				use('craft', to('item', 105)),
				use('craft', to('item', 104), { match: 'tags', quantity: given(5) }),
				use('buy', to('item', 104), { match: 'tags', merchant: to('character', 303), quantity: given(3), purchaseQuantity: given(2) }),
				use('gift', to('character', 301), { preference: 'dislike' })
			]
		}),
		item(103, {
			classification: [kind(1)],
			acquisition: [
				way('craft', to('recipe', 201), { costs: [pay(101, given(4)), pay(104, given(1))] }),
				way('buy', to('character', 303), { costs: [pay(108, given(30)), pay(109, given(2))] }),
				way('level_reward', to('progression', 401), { match: 'item', level: 2, quantity: given(2) }),
				way('quest_reward', to('quest', 503), { match: 'tags' })
			],
			uses: [use('craft', to('item', 104), { quantity: given(2) }), use('gift', to('character', 301), { preference: 'favorite' })]
		}),
		item(104, {
			classification: [kind(2)],
			acquisition: [
				way('craft', to('recipe', 202), { costs: [pay(103, given(2)), anyOf(3, [102, 101], given(5))] }),
				way('buy', to('character', 303), { quantity: given(2), costs: [anyOf(3, [102], given(3))] })
			],
			uses: [use('craft', to('item', 103), { quantity: given(1) })]
		}),
		item(105),
		item(106),
		item(107, { systems: { harvestSource: [{ settings: 1, tool: { state: 'confirmed_source', value: to('item', 106), reasons: [] } }] } }),
		item(108, {
			acquisition: [way('quest_reward', to('quest', 502), { match: 'item', quantity: given(20) })],
			uses: [
				use('buy', to('item', 103), { merchant: to('character', 303), quantity: given(30) }),
				use('buy', to('item', 101), { merchant: { state: 'unresolved' }, quantity: given(1) })
			]
		}),
		item(109),
		item(111, {
			classification: [kind(2)],
			systems: {
				building: [{
					settings: 1, nameState: 'confirmed_source', materials: sure([[pay(101, given(8))], [anyOf(3, [102], given(6))]]),
					placement: likely([{ tags: [label(2)], surface: null, surfaceState: 'not_read' as const, surfaceByTag: [], settings: 1 }])
				}]
			}
		}),
		item(112, { classification: [{ kind: 'decor_category', label: { state: 'no_text' } }], systems: { building: [{ settings: 1, nameState: 'confirmed_source', materials: silent, placement: silent }] } }),
		item(113, { systems: { house: [{ settings: 1, ...sure({ number: given(2), purchase: [[pay(108, given(900))]] }) }] } }),
		item(114, { systems: { mount: gained(silent).map((g) => ({ ...g, movement: silent })) } }),
		item(115, {
			systems: { emote: gained(sure([{ method: 'level_unlock' as const, viaKind: 'progression' as const, via: to('progression', 401), quantity: NONE, level: 2 }])) }
		}),
		item(116, { systems: { emote: gained(silent).map((g) => ({ ...g, motion: { play: 'loop' as const, parts: [], persons: 3 } })) } }),
		item(117, { systems: { offering: offering(['npc'], [to('character', 301)], { contribution: likely({ amount: 70, unit: 'unknown', rewards: null }) }) } }),
		item(118, { systems: { offering: offering(['beacon'], []) } }),
		role,
		landmark(701),
		landmark(702),
		tournament(601, anyOf(4, [101], NONE), [pay(103, given(1))]),
		tournament(602, pay(102), [anyOf(1, [103])]),
		tutorial(801, ['gamepad', 'touch']),
		tutorial(802, ['default']),
		announcement(901),
		...(['house', 'guild', 'festival'] as const).map((progressionKind, i): WebProgression => ({
			type: 'progression', id: String(402 + i), progressionKind, character: NONE,
			levels: [{ level: 1, points: NONE, rewards: [pay(103, given(1))], unlocks: [], quests: [] }],
			...(progressionKind === 'festival' && { festival: { nameState: 'confirmed_source' as const, levels: sure(1), rewards: null } })
		})),
		recipe(201, 103, [pay(101, given(4)), pay(104, given(1))]),
		recipe(202, 104, [pay(103, given(2)), anyOf(3, [102, 101], given(5))]),
		recipe(203, 105, [pay(102)]),
		person(301, {
			giftAccept: { direct: [], conditional: true, tags: null },
			gifts: [
				{ preference: 'favorite', direct: [to('item', 103)], candidates: [to('item', 103)], conditional: false, tags: null },
				{ preference: 'like', direct: [], candidates: [to('item', 101)], conditional: true, tags: [{ role: 'any', state: 'resolved', label: 4 }] },
				{ preference: 'dislike', direct: [to('item', 102)], candidates: [to('item', 104)], conditional: true, tags: null }
			],
			progressions: [to('progression', 401)]
		}),
		person(302),
		person(303),
		person(304),
		{
			type: 'progression', id: '401', progressionKind: 'character', character: to('character', 301),
			levels: [
				{ level: 1, points: given(10), rewards: null, unlocks: [], quests: [] },
				{ level: 2, points: NONE, rewards: [pay(103, given(2))], unlocks: [to('item', 104)], quests: [to('quest', 501)] }
			]
		},
		errand(501, null, { questKind: 'side_quest', giver: to('character', 302) }),
		errand(502, 6, {
			objectives: [goal(0, 'harvest', { target: to('item', 101), quantity: given(6) })],
			rewards: [[pay(108, given(20))]]
		}),
		errand(503, 7, {
			questKind: 'errand_bounty',
			objectives: [goal(0, 'own_item', { targetTags: [{ role: 'any', state: 'resolved', label: 3 }], targetMatches: [to('item', 102)] })],
			rewards: [[anyOf(1, [103])]]
		}),
		errand(504, 7)
	],
	shops: [
		shop(to('character', 303), [108, 109], [[103, [pay(108, given(30)), pay(109, given(2))]], [104, [anyOf(3, [102], given(3))], given(2)]]),
		shop({ state: 'unresolved' }, [108], [[101, [pay(108, given(1))]]])
	],
	texts: [
		...names('item', {
			101: ['Marsh reed', '沼の葦'], 102: ['Red clay', '赤い粘土'], 103: ['Round lamp', '丸い灯り'], 104: ['Long bench', '長い腰掛け'],
			106: 'Small spade', 107: 'Clay mound', 108: 'Tin coin', 109: 'Glass coin',
			111: 'Reed hut', 112: 'Stone arch', 113: 'Wider house', 114: 'Dapple goat', 115: 'Slow bow', 116: 'Quick hop', 117: 'Woven ring', 118: 'Small flame'
		}),
		...names('character', { 301: ['Olda', 'オルダ'], 302: 'Birk', 303: 'Merla' }),
		...names('quest', { 501: 'A quiet favour', 502: 'Reeds for the roof', 503: 'Something earthen', 504: 'Reeds again' }),
		...names('progression', { 401: 'Friendship with Olda', 402: 'Homely years', 403: 'Guild steps', 404: 'Lantern feast' }),
		...names('guild_role', { 1001: 'Ledger keeper' }),
		...names('landmark', { 701: ['Heron pier', 'サギの桟橋'], 702: 'Old weir' }),
		...names('tournament', { 601: 'Reed parade', 602: 'Clay contest' }),
		...messages(801, { gamepad: 'Tilt the stick to walk.', touch: 'Swipe to walk.' }),
		...messages(802, { default: 'Rest when you are tired.' }),
		{ ref: { type: 'announcement', id: '901' }, part: null, field: 'title', locale: 'en', text: 'The pier is open' },
		{ ref: { type: 'announcement', id: '901' }, part: null, field: 'description', locale: 'en', text: 'Come and see the herons.' }
	],
	templates: [],
	labels: [
		{ label: 1, locale: 'en', text: 'Lights' },
		{ label: 1, locale: 'ja', text: '照明' },
		{ label: 2, locale: 'en', text: 'Seats' },
		{ label: 3, locale: 'en', text: 'Earths' },
		{ label: 4, locale: 'en', text: 'Grasses' },
		{ label: 5, locale: 'en', text: 'Windy days' },
		{ label: 6, locale: 'en', text: 'Morning list' },
		{ label: 7, locale: 'en', text: 'Evening list' }
	],
	kinds: [],
	textStates: [],
		dialogues: [],
		dialogueTexts: []
};
