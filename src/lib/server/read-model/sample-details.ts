import type { Dye, GiftXp, QuestCandidates, StateTexts } from '../../contracts/details.ts';
import type { EntityRef, LabelRow, Target } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`: what later exports add to records. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const kind = { state: 'resolved', label: 2 } as const;
const nameless = { state: 'no_text', label: 6 } as const;
const open = (...reasons: Dye['dyeing']['reasons']) => ({ state: 'not_observed', value: null, reasons }) as const;

/** By item. */
export const sampleDyes: Record<'1' | '2', Dye[]> = {
	'1': [{ settings: 1, dyeing: { state: 'confirmed_source', value: { accepts: [], accent: [], parts: [], dye: [nameless] }, reasons: [] }, first: open('no_default_dye_in_client_config') }],
	'2': [
		{
			settings: 1,
			dyeing: {
				state: 'confirmed_source',
				value: {
					accepts: [{ things: [], tags: [{ role: 'all', ...nameless }, { role: 'no', ...kind }] }],
					accent: [{ things: [to('item', '1'), { state: 'unavailable' }], tags: [] }],
					parts: [{ part: 3, accepts: [{ things: [to('item', '1')], tags: [] }], first: to('item', '1') }],
					dye: null
				},
				reasons: []
			},
			first: { state: 'confirmed_source', value: to('item', '1'), reasons: [] }
		},
		{ settings: 1, dyeing: open('tagged_no_dye'), first: open('no_default_dye_in_client_config') }
	]
};

export const sampleGiftXp: GiftXp = {
	state: 'candidate',
	value: { base: [{ label: kind, xp: 7 }, { label: nameless, xp: 3 }], favorite: [{ label: kind, xp: 90 }], likePercent: 15, dislikePercent: -15 },
	reasons: ['server_award_unverified']
};

const calm = { title: { state: 'resolved', label: 4 }, body: { state: 'resolved', label: 5 } } as const;
const rows = [{ level: 0, title: null, body: null }, { level: 1, ...calm }, { level: 2, ...calm }];
export const sampleStateTexts: StateTexts = {
	state: 'candidate',
	value: [{ levels: rows }, { levels: rows.slice(1) }, { levels: rows }],
	reasons: ['selection_rule_not_in_config']
};

/** Of the errand. */
export const sampleCandidates: QuestCandidates = {
	recipeUnlocks: { state: 'candidate', value: [{ item: to('item', '2'), recipe: { state: 'unavailable' } }], reasons: ['recipe_reward_label_without_recipe_reference'] },
	acceptCandidate: { state: 'candidate', value: 'progression_levels', reasons: ['listed_by_progression_level_condition_unconfirmed'] },
	repeatWords: { state: 'candidate', value: ['daily'], reasons: ['name_label_only_repeat_rule_unconfirmed'] },
	refreshWords: { state: 'candidate', value: ['weekly'], reasons: ['period_label_only_refresh_time_unknown'] }
};

export const sampleDetailLabels: LabelRow[] = [
	{ label: 3, locale: 'en', text: 'Invented Voice' },
	{ label: 3, locale: 'ja', text: '架空の声' },
	{ label: 4, locale: 'en', text: 'Invented calm' },
	{ label: 4, locale: 'ja', text: '架空の静けさ' },
	{ label: 5, locale: 'en', text: 'Nothing happens in this invented place.' },
	{ label: 5, locale: 'ja', text: '架空の場所では何も起きていない。' }
];
