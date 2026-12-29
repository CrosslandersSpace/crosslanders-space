/** Adds dyeing, numbers of gifts, texts about a state, candidates of a quest and words for speakers. Everything is invented. */
import type { Fixture } from './package.ts';
import { claim, withSystems } from './systems.ts';

type Row = Record<string, unknown>;
const tag = { tag: 'int_tag', reference_state: 'resolved' };
const nameless = { tag: null, reference_state: 'no_text', target_ref: { dataset: 'tags', id: 'int_quiet' } };
const condition = (over: Row = {}): Row => ({ item_id: null, reference_state: null, choice: null, tag_refs: [], ...over });
const dyeing = (over: Row = {}): Row => ({ accepts: null, accent_accepts: null, parts: null, palette: null, ...over });
export const noFirst = () => claim('not_observed', { dye: null }, ['no_default_dye_in_client_config']);
export const speaker = (id: number | null, word: string, same: boolean): Row => ({
	type: id === null ? null : 'character',
	reference_state: id === null ? 'unresolved' : 'resolved',
	ref: id === null ? null : { dataset: 'characters', id, field: 'name' },
	labels: [{ ref: { dataset: 'speakers', id: word, field: 'text' }, same_key_as_name: same }]
});

/** `before`: what the package has besides. */
export function withDetails(f: Fixture, before: (f: Fixture) => void = withSystems): void {
	before(f);
	const [pebble, lamp, kit] = f.datasets.items!;
	pebble!.dye = [{ config_items: 1, settings: claim('confirmed_source', dyeing({ palette: { named_assets: ['lut', 'pattern'], tag_refs: [nameless], glow: { slots: [14, 15] } } })), default_dye: noFirst() }];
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
			...Array.from({ length: 3 }, (_, n) => ({ dataset: 'progressions', id: 'int_progression', field: `status_message_0_level_${n}_body`, key: 'IntBody', text: `Nothing happens. ${locale}` }))
		);
}
