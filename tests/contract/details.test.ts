/** Dyeing, numbers of gifts, texts about a state, candidates of a quest, and what a dialogue calls a speaker. */
import { describe, expect, it } from 'vitest';
import type { WebCharacter, WebItem, WebProgression, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { claim, withSystems } from '../fixtures/systems.ts';

type Row = Record<string, unknown>;
const tag = { tag: 'int_tag', reference_state: 'resolved' };
const nameless = { tag: null, reference_state: 'no_text', target_ref: { dataset: 'tags', id: 'int_quiet' } };
const condition = (over: Row = {}): Row => ({ item_id: null, reference_state: null, choice: null, tag_refs: [], ...over });
const dyeing = (over: Row = {}): Row => ({ accepts: null, accent_accepts: null, parts: null, palette: null, ...over });
const noFirst = () => claim('not_observed', { dye: null }, ['no_default_dye_in_client_config']);
const speaker = (id: number | null, word: string, same: boolean): Row => ({
	type: id === null ? null : 'character',
	reference_state: id === null ? 'unresolved' : 'resolved',
	ref: id === null ? null : { dataset: 'characters', id, field: 'name' },
	labels: [{ ref: { dataset: 'speakers', id: word, field: 'text' }, same_key_as_name: same }]
});

function withDetails(f: Fixture): void {
	withSystems(f);
	const [pebble, lamp, kit] = f.datasets.items!;
	pebble!.dye = [{ config_items: 1, settings: claim('confirmed_source', dyeing({ palette: { named_assets: ['lut', 'pattern'], tag_refs: [nameless] } })), default_dye: noFirst() }];
	lamp!.dye = [
		{
			config_items: 2,
			settings: claim('confirmed_source', dyeing({
				accepts: [condition({ tag_refs: [{ role: 'all', ...nameless }, { role: 'no', ...tag }] })],
				accent_accepts: [condition({ choice: [{ item_id: 11, reference_state: 'resolved' }, { item_id: null, reference_state: 'unavailable' }] })],
				parts: [{ part: 3, accepts: [condition({ item_id: 11, reference_state: 'resolved' })], default_dye: null }]
			}), [], 'resolved'),
			default_dye: claim('confirmed_source', { dye: { item_id: 11, reference_state: 'resolved' } }, [], 'resolved')
		}
	];
	kit!.dye = [{ config_items: 1, settings: claim('not_observed', dyeing(), ['tagged_no_dye']), default_dye: noFirst() }];
	const [person, stranger] = f.datasets.characters!;
	person!.gift_xp = claim('candidate', { base: [{ ...tag, xp: 7 }], favorite: [{ ...nameless, xp: 90 }], like_percent: 15, dislike_percent: -15 }, ['server_award_unverified'], 'resolved');
	stranger!.gift_xp = null;
	const level = (n: number, header: string | null) => ({ level: n, header_key: header, body_key: 'IntBody', raw_number: 3 });
	f.datasets.progressions![0]!.status_messages = claim('candidate', { lists: [{ levels: [level(0, 'IntHeader'), level(1, 'IntHeader'), level(2, null)] }], list_use: 'unknown', raw_number_meaning: 'unknown' }, ['selection_rule_not_in_config'], 'resolved');
	const [one, two] = f.datasets.quests!;
	Object.assign(one!, {
		speaker_refs: [speaker(21, 'IntVoice', false), speaker(22, 'IntOwn', true), speaker(null, 'IntNobody', false)],
		recipe_unlock: claim('candidate', { entries: [{ item_id: 12, reference_state: 'resolved', basis: 'gift_recipe_reward_label', recipe: { recipe_id: null, reference_state: 'unavailable' } }] }, ['recipe_reward_label_without_recipe_reference'], 'unresolved'),
		accept_candidate: claim('candidate', { basis: 'progression_levels', condition: null }, ['listed_by_progression_level_condition_unconfirmed']),
		repeat_rule: claim('candidate', { basis: 'internal_name_label', label: 'daily', rule: null }, ['name_label_only_repeat_rule_unconfirmed']),
		refresh: claim('candidate', { period_labels: [{ basis: 'errand_group', label: 'daily' }, { basis: 'name_key', label: 'daily' }], refresh_time: null }, ['period_label_only_refresh_time_unknown'])
	});
	Object.assign(two!, { speaker_refs: [], recipe_unlock: null, accept_candidate: null, repeat_rule: null, refresh: null });
	for (const locale of ['en', 'ja'])
		f.datasets[`localization/${locale}`]!.push(
			...['IntVoice', 'IntOwn', 'IntNobody'].map((word) => ({ dataset: 'speakers', id: word, field: 'text', key: word, text: `Voice ${word.slice(3)} ${locale}` })),
			...[0, 1].map((n) => ({ dataset: 'progressions', id: 'int_progression', field: `status_message_0_level_${n}_header`, key: 'IntHeader', text: `Calm ${locale}` })),
			...[0, 1, 2].map((n) => ({ dataset: 'progressions', id: 'int_progression', field: `status_message_0_level_${n}_body`, key: 'IntBody', text: `Nothing happens. ${locale}` }))
		);
}
async function load(change: (f: Fixture) => void = () => {}, prepare = withDetails) {
	const f = fixture();
	prepare(f);
	change(f);
	return withPackage(f, (root) => importPackage(root));
}
const get = <T>(p: WebProjection | null, type: string, id: string) => p!.entities.find((e) => e.type === type && e.id === id) as T;
const item = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } });
const label = { state: 'resolved', label: expect.any(Number) };
const quiet = { state: 'no_text', label: expect.any(Number) };
const wordsOf = (p: WebProjection, ref: unknown, locale = 'en') => p.labels.filter((l) => l.label === (ref as { label: number }).label && l.locale === locale).map((l) => l.text);

describe('the later facts', () => {
	it('are read without an unknown field, and nothing internal is left', async () => {
		const { report, projection } = await load();
		expect(report.status).toBe('accepted');
		expect(report.issues.map((i) => i.code)).not.toEqual(expect.arrayContaining(['unknown_field']));
		expect(report.issues.map((i) => i.code)).not.toContain('unknown_reason');
		expect(JSON.stringify(projection)).not.toMatch(/int_|Int[A-Z]|7001|"lut"/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('keep what a dye has to be, for the item, its accent and its parts', async () => {
		const { projection } = await load();
		const [dye] = get<WebItem>(projection, 'item', '12').systems!.dye!;
		expect(dye).toEqual({
			settings: 2,
			dyeing: {
				state: 'confirmed_source',
				reasons: [],
				value: {
					accepts: [{ things: [], tags: [{ role: 'all', ...quiet }, { role: 'no', ...label }] }],
					accent: [{ things: [item('11'), { state: 'unavailable' }], tags: [] }],
					parts: [{ part: 3, accepts: [{ things: [item('11')], tags: [] }], first: null }],
					dye: null
				}
			},
			first: { state: 'confirmed_source', value: item('11'), reasons: [] }
		});
		expect(get<WebItem>(projection, 'item', '11').systems!.dye![0]!.dyeing.value).toEqual({ accepts: [], accent: [], parts: [], dye: [quiet] });
	});
	it('keep a missing setting for dyes as missing, and no field as no statement', async () => {
		const { projection } = await load();
		expect(get<WebItem>(projection, 'item', '13').systems!.dye![0]!.dyeing).toEqual({ state: 'not_observed', value: null, reasons: ['tagged_no_dye'] });
		expect(get<WebItem>(projection, 'item', '14').systems).not.toHaveProperty('dye');
	});
	it('keep the numbers of gifts as they are', async () => {
		const { projection } = await load();
		expect(get<WebCharacter>(projection, 'character', '21').giftXp).toEqual({
			state: 'candidate',
			reasons: ['server_award_unverified'],
			value: { base: [{ label, xp: 7 }], favorite: [{ label: quiet, xp: 90 }], likePercent: 15, dislikePercent: -15 }
		});
		expect(get<WebCharacter>(projection, 'character', '22').giftXp).toBeNull();
	});
	it('keep the texts about a state, each once, and not its number', async () => {
		const { projection } = await load();
		const { stateTexts } = get<WebProgression>(projection, 'progression', '51');
		const [list] = stateTexts!.value!;
		expect(list!.levels.map((l) => [l.level, l.title, l.body])).toEqual([[0, label, label], [1, label, label], [2, null, label]]);
		expect(Object.keys(list!.levels[0]!)).toEqual(['level', 'title', 'body']);
		expect(list!.levels[0]!.title).toEqual(list!.levels[1]!.title);
		expect(wordsOf(projection!, list!.levels[0]!.title)).toEqual(['Calm en']);
		expect(wordsOf(projection!, list!.levels[2]!.body, 'ja')).toEqual(['Nothing happens. ja']);
	});
	it('keep candidates of a quest apart from what is stated', async () => {
		const { projection } = await load();
		const one = get<WebQuest>(projection, 'quest', '31');
		expect(one.recipeUnlocks!.value).toEqual([{ item: item('12'), recipe: { state: 'unavailable' } }]);
		expect(one.acceptCandidate).toMatchObject({ state: 'candidate', value: 'progression_levels' });
		expect(one.repeatWords).toMatchObject({ state: 'candidate', value: ['daily'] });
		expect(one.refreshWords).toMatchObject({ state: 'candidate', value: ['daily'] });
		expect(get<WebQuest>(projection, 'quest', '32')).toMatchObject({ recipeUnlocks: null, acceptCandidate: null, repeatWords: null, refreshWords: null });
	});
	it('lead from a dye to what has it at first, once, and from an item to the quests with its recipe', async () => {
		const links = async (change?: (f: Fixture) => void, prepare?: typeof withDetails) =>
			referencesOf((await load(change, prepare)).projection!.entities)
				.filter((r) => r.kind === 'default_dye' || r.kind === 'recipe_unlock')
				.map((r) => [r.kind, r.from.id, r.to.id, r.state]);
		const both = [
			['default_dye', '12', '11', 'confirmed_source'],
			['recipe_unlock', '31', '12', 'candidate']
		];
		expect(await links()).toEqual(both);
		// Of a part only.
		expect(
			await links((f) => {
				const [dye] = f.datasets.items![1]!.dye;
				dye.default_dye = noFirst();
				dye.settings.parts[0].default_dye = { item_id: 11, reference_state: 'resolved' };
			})
		).toEqual(both);
		expect(await links(undefined, withSystems)).toEqual([]);
	});
	it('are absent when the export does not have them', async () => {
		const { projection } = await load(undefined, withSystems);
		expect(get<WebCharacter>(projection, 'character', '21')).not.toHaveProperty('giftXp');
		expect(get<WebProgression>(projection, 'progression', '51')).not.toHaveProperty('stateTexts');
		for (const field of ['recipeUnlocks', 'acceptCandidate', 'repeatWords', 'refreshWords'])
			expect(get<WebQuest>(projection, 'quest', '31')).not.toHaveProperty(field);
	});
});

describe('what a dialogue calls a speaker', () => {
	it('is kept where it is not the name of the record, also for one that is not known', async () => {
		const { projection } = await load();
		const { speakers } = get<WebQuest>(projection, 'quest', '31');
		expect(speakers).toEqual([
			{ state: 'resolved', ref: { type: 'character', id: '21' }, words: [label] },
			{ state: 'resolved', ref: { type: 'character', id: '22' } },
			{ state: 'unresolved', words: [label] }
		]);
		expect(wordsOf(projection!, speakers![0]!.words![0], 'ja')).toEqual(['Voice Voice ja']);
		expect(projection!.labels.some((l) => l.text.startsWith('Voice Own'))).toBe(false);
	});
	it('is collected for one that stands there twice', async () => {
		const { projection } = await load((f) => (f.datasets.quests![0]!.speaker_refs = [speaker(21, 'IntOwn', true), speaker(21, 'IntVoice', false), speaker(21, 'IntVoice', false)]));
		expect(get<WebQuest>(projection, 'quest', '31').speakers).toEqual([{ state: 'resolved', ref: { type: 'character', id: '21' }, words: [label] }]);
	});
	it('does not name the record', async () => {
		const { projection } = await load((f) => {
			for (const l of ['en', 'ja']) f.datasets[`localization/${l}`] = f.datasets[`localization/${l}`]!.filter((t) => t.dataset !== 'characters');
			f.datasets.quests![0]!.speaker_refs = [{ ...speaker(21, 'IntVoice', false), reference_state: 'no_text', ref: null, target_ref: { dataset: 'characters', id: 21 } }];
		});
		expect(projection!.texts.filter((t) => t.ref.type === 'character' && t.ref.id === '21' && t.field === 'name')).toEqual([]);
		expect(get<WebQuest>(projection, 'quest', '31').speakers).toMatchObject([{ ref: { id: '21' }, words: [label] }]);
	});
});

describe('a package is held', () => {
	const quest = (f: Fixture) => f.datasets.quests![0]!;
	it.each<[string, string, (f: Fixture) => void]>([
		['a condition to accept that has a value', 'unknown_value', (f) => (quest(f).accept_candidate.condition = { level: 2 })],
		['a rule for repeating', 'unknown_value', (f) => (quest(f).repeat_rule.rule = 'weekly')],
		['a time for refreshing', 'unknown_value', (f) => (quest(f).refresh.refresh_time = 5)],
		['a new word for a period', 'unknown_value', (f) => (quest(f).repeat_rule.label = 'monthly')],
		['a known use of the lists', 'unknown_value', (f) => (f.datasets.progressions![0]!.status_messages.list_use = 'season')],
		['a number beside a text that is too large', 'unknown_value', (f) => (f.datasets.progressions![0]!.status_messages.lists[0].levels[0].raw_number = 7001)],
		['a number beside a text that is zero', 'unknown_value', (f) => (f.datasets.progressions![0]!.status_messages.lists[0].levels[0].raw_number = 0)],
		['a new kind of asset', 'unknown_value', (f) => (f.datasets.items![0]!.dye[0].settings.palette.named_assets = ['int_new'])],
		['confirmed numbers of gifts', 'candidate_stated_as_confirmed', (f) => (f.datasets.characters![0]!.gift_xp.state = 'confirmed_source')],
		['a confirmed recipe', 'candidate_stated_as_confirmed', (f) => (quest(f).recipe_unlock.state = 'confirmed_source')],
		['a new text of a progression', 'unknown_text_field', (f) => f.datasets['localization/en']!.push({ dataset: 'progressions', id: 'int_progression', field: 'status_message_new', key: 'IntNew', text: 'New' })]
	])('for %s', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
	it('and rejected for a value that its state does not have', async () => {
		const { report } = await load((f) => (f.datasets.items![2]!.dye[0].settings.accepts = []));
		expect(report.status).toBe('rejected');
	});
});
