import type { GuidanceEntity, WebTournament } from '../../contracts/guidance.ts';
import type { EntityRef, Slot, TemplateRow, TextField, TextRow } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`. */
const reward = (id: string, value: number): Slot => ({
	kind: 'target',
	target: { state: 'resolved', ref: { type: 'item', id } },
	conditional: false,
	tags: [],
	quantity: { state: 'given', value }
});
const tournament = (id: string, twin: string, rewards: WebTournament['rewards']['value'], entryChecks: WebTournament['entryChecks']): WebTournament => ({
	type: 'tournament',
	id,
	nameState: 'confirmed_source',
	described: true,
	entry: {
		state: 'candidate',
		value: { kind: 'condition', tags: [{ role: 'all', state: 'resolved', label: 2 }], matches: null, quantity: { state: 'not_given' } },
		reasons: ['final_ranking_not_read']
	},
	entryChecks,
	statedPeriods: [{ period: 'hourly', meaning: 'starts', about: 'tournament' }],
	rewards: { state: 'candidate', value: rewards ?? [], reasons: ['place_meaning_inferred'] },
	sameTitle: [{ target: { state: 'resolved', ref: { type: 'tournament', id: twin } }, differsIn: ['rewards'] }],
	schedule: 'not_read',
	limits: 'not_read',
	playerRequirements: 'not_read'
});
const announcement = (id: string, button: boolean, period: 'not_given' | 'not_read'): GuidanceEntity => ({
	type: 'announcement',
	id,
	text: { state: 'confirmed_source', value: { title: true, description: true, button }, reasons: [] },
	origin: 'client_definition',
	region: 'not_given',
	period,
	currentlyShown: 'not_given'
});

export const sampleGuidance: GuidanceEntity[] = [
	{ type: 'landmark', id: '15', nameState: 'confirmed_source', location: 'not_read', discovery: 'not_read', facilities: 'not_read' },
	tournament('16', '17', [
		{ placeKind: 'rank', number: 1, rewards: [reward('2', 800)] },
		{ placeKind: 'top_percent', number: 10, rewards: null }
	], { lengthSeconds: 2700, better: 'lower' }),
	tournament('17', '16', [{ placeKind: 'rank', number: 1, rewards: [reward('1', 600)] }], { lengthSeconds: 7200, better: 'higher' }),
	{
		type: 'tutorial',
		id: '18',
		texts: {
			state: 'candidate',
			value: [
				{ step: 0, messages: [{ position: 0, inputs: ['default'] }] },
				{ step: 1, messages: [{ position: 1, inputs: ['gamepad', 'keyboard'] }] }
			],
			reasons: ['description_and_hint_not_told_apart']
		},
		hint: { state: 'unknown', value: null, reasons: ['description_and_hint_not_told_apart'] },
		conditions: { state: 'candidate', value: 'given_not_understood', reasons: ['condition_types_not_understood'] },
		inputKinds: 'inferred_from_key_names',
		playerGroup: 'not_given',
		feature: 'not_given'
	},
	announcement('19', true, 'not_given'),
	/** Its title has a gap, so it cannot be its name. */
	announcement('20', false, 'not_read')
];

const text = (type: EntityRef['type'], id: string, field: TextField, en: string, ja: string, position?: number): TextRow[] =>
	(['en', 'ja'] as const).map((locale) => ({
		ref: { type, id },
		part: position === undefined ? null : { kind: 'message', position },
		field,
		locale,
		text: locale === 'en' ? en : ja
	}));
export const sampleGuidanceTexts: TextRow[] = [
	...text('landmark', '15', 'name', 'Sample Mill', 'サンプルの水車小屋'),
	...['16', '17'].flatMap((id) => [
		...text('tournament', id, 'name', 'Sample Kite Contest', 'サンプルの凧大会'),
		...text('tournament', id, 'description', 'Bring a kite.', '凧を持ってこよう。')
	]),
	...text('tutorial', '18', 'message_default', 'You can glide.', '滑空できます。', 0),
	...text('tutorial', '18', 'message_gamepad', 'Hold [button] to glide.', '[ボタン]長押しで滑空。', 1),
	...text('tutorial', '18', 'message_keyboard', 'Press [button] to glide.', '[ボタン]を押して滑空。', 1),
	...text('announcement', '19', 'title', 'Sample Notice', 'サンプルのお知らせ'),
	...text('announcement', '19', 'button', 'Go there', '移動する'),
	...text('announcement', '20', 'description', 'An invented text.', '架空の文章。')
];
const template = (id: string, field: TextField, en: TemplateRow['segments'], ja: TemplateRow['segments']): TemplateRow[] =>
	(['en', 'ja'] as const).map((locale) => ({
		ref: { type: 'announcement', id },
		part: null,
		field,
		locale,
		segments: locale === 'en' ? en : ja
	}));
export const sampleGuidanceTemplates: TemplateRow[] = [
	...template('19', 'description', ['The mill closes at ', null, '.'], ['水車小屋は', null, 'に閉まります。']),
	...template('20', 'title', ['News from ', null], [null, 'からの知らせ'])
];
