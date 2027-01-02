import type {
	EntityRef,
	Target,
	TemplateRow,
	TextField,
	TextRow,
	WebProjection
} from '../../contracts/web.ts';
import { sampleCandidates, sampleDetailLabels, sampleDyes, sampleGiftXp, sampleStateTexts } from './sample-details.ts';
import { sampleDialogues, sampleDialogueTexts } from './sample-dialogues.ts';
import { sampleGuidance, sampleGuidanceTemplates, sampleGuidanceTexts } from './sample-guidance.ts';
import { sampleListed, sampleListedLabels, sampleListedTexts } from './sample-listed.ts';
import { sampleOpeningLabels, withOpenings } from './sample-openings.ts';
import { withSongs } from './sample-songs.ts';
import { sampleStandLabels, withStands } from './sample-stands.ts';
import { sampleItemTexts, withFacts } from './sample-recorded.ts';
import { sampleQuests, sampleQuestTexts } from './sample-quests.ts';
import { sampleFestival, sampleRole, sampleSystems } from './sample-systems.ts';

/** Invented records that show every state in the shell. Replaced by the read model later. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const unknown = { state: 'not_given' } as const;
const amount = (value: number) => ({ state: 'given', value }) as const;

const text = (
	type: EntityRef['type'],
	id: string,
	field: TextField,
	en: string,
	ja: string | null,
	part: TextRow['part'] = null
): TextRow[] => [
	{ ref: { type, id }, part, field, locale: 'en', text: en },
	...(ja === null ? [] : [{ ref: { type, id }, part, field, locale: 'ja' as const, text: ja }])
];

const noTarget = { stage: 0, order: 1, target: unknown, targetTags: [], targetMatches: null, level: null, quantity: unknown };

const hint = (
	quest: string,
	position: number,
	en: TemplateRow['segments'],
	ja: TemplateRow['segments']
): TemplateRow[] =>
	(['en', 'ja'] as const).map((locale) => ({
		ref: { type: 'quest', id: quest },
		part: { kind: 'objective', position },
		field: 'hint',
		locale,
		segments: locale === 'en' ? en : ja
	}));

const records: WebProjection = {
	release: null,
	entities: [
		{
			type: 'item',
			id: '1',
			kind: 'material',
			systems: { ...sampleSystems['1'], dye: sampleDyes['1'] },
			maxStack: amount(50),
			classification: [],
			acquisition: [],
			sell: [],
			uses: [
				{
					use: 'craft',
					match: 'item',
					target: to('item', '2'),
					merchant: unknown,
					quantity: amount(4),
					purchaseQuantity: unknown,
					preference: 'not_given'
				}
			]
		},
		{
			type: 'item',
			id: '2',
			kind: 'furniture',
			systems: { ...sampleSystems['2'], dye: sampleDyes['2'] },
			maxStack: unknown,
			classification: [{ kind: 'rarity', label: { state: 'resolved', label: 1 } }, { kind: 'shown_term', label: { state: 'resolved', label: 72 } }],
			acquisition: [
				{
					method: 'craft',
					viaKind: 'recipe',
					via: to('recipe', '7'),
					match: 'not_given',
					level: null,
					quantity: unknown,
					costs: [
						{ kind: 'target', target: to('item', '1'), conditional: false, tags: null, quantity: amount(4) },
						{
							kind: 'choice',
							options: 3,
							items: [to('item', '1'), to('item', '2'), { state: 'unavailable' }],
							quantity: amount(1)
						},
						{
							kind: 'condition',
							tags: [
								{ role: 'all', state: 'resolved', label: 2 },
								{ role: 'no', state: 'no_text' }
							],
							matches: [to('item', '1')],
							quantity: unknown
						}
					]
				},
				{
					method: 'quest_reward',
					viaKind: 'quest',
					via: to('quest', '4'),
					match: 'item',
					level: null,
					quantity: amount(1),
					costs: null
				},
				{
					method: 'buy',
					viaKind: 'merchant',
					via: { state: 'unresolved' },
					match: 'not_given',
					level: null,
					quantity: unknown,
					costs: [{ kind: 'target', target: { state: 'unavailable' }, conditional: true, tags: [{ role: 'any', state: 'no_text' }], quantity: amount(9) }]
				},
				{
					method: 'buy',
					viaKind: 'merchant',
					via: unknown,
					match: 'not_given',
					level: null,
					quantity: unknown,
					costs: [{ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(20) }],
					gives: 'recipe',
					anyShop: true,
					shopReason: 'stock_sent_by_server',
					countedInClient: 1
				},
				{
					method: 'reward_table',
					viaKind: 'reward_table',
					via: { state: 'unresolved' },
					match: 'item',
					level: null,
					quantity: amount(1),
					costs: null,
					holders: [{ kind: 'quest_step', target: to('quest', '4'), stage: 0 }, { kind: 'quest_step', target: to('quest', '4'), stage: 1 }, { kind: 'bounty', target: to('bounty', '63') }]
				}
			],
			sell: [[{ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(3) }]],
			uses: [
				{
					use: 'gift',
					match: 'not_given',
					target: to('character', '3'),
					merchant: unknown,
					quantity: unknown,
					purchaseQuantity: unknown,
					preference: 'favorite'
				}
			]
		},
		{
			type: 'character',
			id: '3',
			giftAccept: {
				direct: [],
				conditional: true,
				tags: [
					{ role: 'any', state: 'resolved', label: 2 },
					{ role: 'any', state: 'no_text' }
				]
			},
			gifts: [
				{ preference: 'favorite', direct: [to('item', '2')], candidates: [to('item', '2')], conditional: false, tags: null },
				{ preference: 'like', direct: [], candidates: [to('item', '1'), { state: 'unavailable' }], conditional: true, tags: null }
			],
			progressions: [to('progression', '8')],
			speakersRead: true,
			giftXp: sampleGiftXp
		},
		{
			type: 'quest',
			id: '4',
			questKind: 'errand',
			giver: to('character', '3'),
			acceptCondition: 'not_read',
			repeatRule: 'unknown',
			errandGroup: { state: 'resolved', label: 2 },
			speakers: [to('character', '3'), { state: 'unresolved' }],
			...sampleCandidates,
			objectives: [
				{ position: 0, stage: 0, order: 1, kind: 'harvest', targetTags: [], targetMatches: null, hintArgs: [{ state: 'resolved', basis: 'inferred', ref: { type: 'item', id: '1' } }], things: null, numbers: null, target: to('item', '1'), level: null, quantity: amount(6) },
				{ position: 1, stage: 1, order: 1, kind: 'unknown', targetTags: [{ role: 'any', state: 'resolved', label: 1 }, { role: 'any', state: 'resolved', label: 2 }], targetMatches: [], hintArgs: [{ state: 'several' }], things: null, numbers: null, target: { state: 'unresolved' }, level: null, quantity: unknown }
			],
			completionRequires: [{ stage: 1, target: to('quest', '5'), conditional: false, tags: null, quantity: amount(1) }],
			progressions: [],
			rewards: [[{ kind: 'target', target: to('item', '2'), conditional: false, tags: null, quantity: amount(1) }]]
		},
		{
			type: 'quest',
			id: '5',
			questKind: 'unknown',
			giver: unknown,
			acceptCondition: 'unknown',
			repeatRule: 'unknown',
			errandGroup: null,
			objectives: [
				{
					...noTarget, position: 0, kind: 'take_photo', hintArgs: null,
					things: [
						{ slot: 'subject', subject: 0, relation: 'is', target: to('character', '3') },
						{ slot: 'subject', subject: 0, relation: 'all', label: { state: 'resolved', label: 2 } },
						{ slot: 'subject', subject: 0, relation: 'all', label: { state: 'no_text' } },
						{ slot: 'subject', subject: 1, relation: 'one_of', target: to('item', '1') },
						{ slot: 'subject', subject: 1, relation: 'one_of', target: { state: 'unavailable' } }
					],
					numbers: [
						{ slot: 'quantity', subject: 0, quantity: unknown, unit: 'not_applicable' },
						{ slot: 'quantity', subject: 1, quantity: amount(2), unit: 'not_applicable' }
					]
				},
				{
					...noTarget, position: 1, kind: 'deliver', target: to('item', '1'), quantity: amount(1),
					hintArgs: [{ state: 'resolved', basis: 'inferred', value: 250, unit: 'unknown' }],
					things: [],
					numbers: [{ slot: 'quality', subject: null, quantity: amount(250), unit: 'unknown' }]
				},
				{ ...noTarget, position: 2, kind: 'serenade', hintArgs: null, things: [], numbers: [], required: { value: 1, basis: 'client' } },
				{
					...noTarget, position: 3, kind: 'dye', hintArgs: null, numbers: [], required: { value: 3, basis: 'files' },
					things: [
						{ slot: 'dye', subject: null, relation: 'any', label: { state: 'resolved', label: 2 } },
						{ slot: 'station', subject: null, relation: 'is', target: { state: 'unavailable' } }
					]
				},
				{ ...noTarget, position: 4, kind: 'minigame', hintArgs: null, things: [{ slot: 'object', subject: null, relation: 'is', target: { state: 'unresolved' } }], numbers: [] },
				{ ...noTarget, position: 5, kind: 'special_condition', hintArgs: null, things: [], numbers: [{ slot: 'players', subject: null, quantity: amount(5), unit: 'not_applicable' }] },
				{
					...noTarget, position: 6, kind: 'statistic', hintArgs: null, numbers: [],
					things: [
						{ slot: 'use', subject: null, relation: 'one_of', target: to('item', '1') },
						{ slot: 'use', subject: null, relation: 'one_of', target: { state: 'unavailable' } }
					]
				}
			],
			completionRequires: null,
			progressions: [],
			rewards: []
		},
		{
			type: 'collection',
			id: '6',
			kind: 'set',
			categories: [],
			groups: [],
			members: null,
			items: [to('item', '1'), to('item', '2')],
			rewards: [
				{ target: to('item', '1'), quantity: unknown },
				{ target: { state: 'unavailable' }, quantity: unknown }
			],
			grantCondition: 'not_given'
		},
		{
			type: 'recipe',
			id: '7',
			output: to('item', '2'),
			outputQuantity: unknown,
			options: [
				{
					option: 0,
					station: { state: 'unresolved' },
					costs: [
						{ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(4) },
						{ kind: 'choice', options: 3, items: null, quantity: amount(1) }
					]
				}
			]
		},
		{
			type: 'progression',
			id: '8',
			progressionKind: 'character',
			character: to('character', '3'),
			holders: [to('character', '3')],
			levels: [
				{ level: 1, points: unknown, rewards: null, unlocks: [], quests: [] },
				{
					level: 2,
					points: amount(0),
					rewards: [
						{ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(3) }
					],
					unlocks: [to('item', '2'), { state: 'unavailable' }, { state: 'unresolved' }],
					quests: [to('quest', '4')]
				}
			]
		},
		{
			type: 'progression',
			id: '9',
			progressionKind: 'guild',
			character: { state: 'not_given' },
			stateTexts: sampleStateTexts,
			levels: [{ level: 1, points: amount(5), rewards: null, unlocks: [], quests: [] }]
		},
		{
			type: 'progression',
			id: '10',
			progressionKind: 'unknown',
			character: { state: 'not_given' },
			levels: [{ level: 1, points: unknown, rewards: null, unlocks: [], quests: [] }]
		},
		...sampleQuests,
		sampleRole,
		{
			type: 'progression',
			id: '14',
			progressionKind: 'festival',
			character: { state: 'not_given' },
			levels: [{ level: 1, points: amount(20), rewards: null, unlocks: [], quests: [] }],
			festival: sampleFestival
		},
		...sampleGuidance,
		...sampleListed
	],
	shops: [
		{
			type: 'shop',
			merchant: to('character', '3'),
			currencies: [to('item', '1')],
			stock: [
				{
					target: to('item', '2'),
					option: 0,
					quantity: unknown,
					countedInClient: 1,
					costs: [
						{ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(9) }
					]
				}
			]
		},
		{ type: 'shop', merchant: { state: 'unresolved' }, name: { state: 'resolved', label: 2 }, currencies: [], stock: [] }
	],
	texts: [
		...text('item', '1', 'name', 'Sample Reed', 'サンプルの葦'),
		...text('item', '2', 'name', 'Sample Lantern', 'サンプルの灯り'),
		...text('item', '2', 'description', 'An invented lantern.', null),
		...text('character', '3', 'name', 'Sample Neighbour', 'サンプルの隣人'),
		...text('quest', '4', 'name', 'Sample Errand', 'サンプルの用事'),
		...text('quest', '5', 'name', 'Sample Visit', 'サンプルの訪問'),
		...text('progression', '8', 'name', 'Sample Friendship', 'サンプルの友情'),
		...text('progression', '10', 'name', 'Sample Path', 'サンプルの道'),
		...text('progression', '8', 'title', 'Good neighbour', 'よき隣人', { kind: 'level', position: 2 }),
		...text('collection', '6', 'name', 'Sample Set', 'サンプルのセット'),
		...text('guild_role', '13', 'name', 'Sample Gardener', 'サンプルの庭師'),
		...text('progression', '14', 'name', 'Sample Lantern Night', 'サンプルの灯りの夜'),
		...sampleQuestTexts,
		...sampleGuidanceTexts,
		...sampleListedTexts
	],
	templates: [
		...hint('4', 0, ['Gather ', 0, '.'], [0, 'を集める。']),
		...hint('4', 1, ['Bring ', 0, ' back.'], [0, 'を持ち帰る。']),
		...hint('5', 1, ['Bring a reed of ', 0, '.'], [0, 'の葦を届ける。']),
		{ ref: { type: 'guild_role', id: '13' }, part: null, field: 'description', locale: 'en', segments: [0, ' proposes ', 1, ' things and tends ', null, ' beds.'] },
		{ ref: { type: 'guild_role', id: '13' }, part: null, field: 'description', locale: 'ja', segments: [0, 'は', 1, '件を提案し、', null, 'つの花壇を世話する。'] },
		...sampleGuidanceTemplates
	],
	labels: [
		...sampleListedLabels,
		{ label: 1, locale: 'en', text: 'Sample grade' },
		{ label: 1, locale: 'ja', text: 'サンプル等級' },
		{ label: 2, locale: 'en', text: 'Sample kind' },
		{ label: 2, locale: 'ja', text: 'サンプル分類' },
		...sampleDetailLabels,
		...sampleItemTexts,
		...sampleOpeningLabels,
		...sampleStandLabels
	],
	kinds: [{ questKind: 'errand', locale: 'en', text: 'Sample kind of quest' }],
	textStates: [],
	dialogues: sampleDialogues,
	dialogueTexts: sampleDialogueTexts
};
export const sample: WebProjection = { ...records, entities: withStands(withSongs(withOpenings(withFacts(records.entities)))) };
