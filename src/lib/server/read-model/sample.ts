import type { EntityRef, Target, TextField, TextRow, WebProjection } from '../../contracts/web.ts';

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

export const sample: WebProjection = {
	entities: [
		{
			type: 'item',
			id: '1',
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
			maxStack: unknown,
			classification: [{ position: 0, kind: 'rarity' }],
			acquisition: [
				{
					method: 'craft',
					viaKind: 'recipe',
					via: to('recipe', '7'),
					match: 'not_given',
					level: null,
					quantity: unknown,
					costs: [
						{ kind: 'target', target: to('item', '1'), conditional: false, quantity: amount(4) },
						{ kind: 'choice', options: 3, quantity: amount(1) },
						{ kind: 'condition', quantity: unknown }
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
					costs: [{ kind: 'target', target: { state: 'unavailable' }, conditional: true, quantity: amount(9) }]
				}
			],
			sell: [],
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
			gifts: [
				{ preference: 'favorite', direct: [to('item', '2')], candidates: [to('item', '2')], conditional: false },
				{ preference: 'like', direct: [], candidates: [to('item', '1'), { state: 'unavailable' }], conditional: true }
			],
			progressions: []
		},
		{
			type: 'quest',
			id: '4',
			giver: to('character', '3'),
			objectives: [
				{ position: 0, stage: 0, order: 1, target: to('item', '1'), level: null, quantity: amount(6) },
				{ position: 1, stage: 1, order: 1, target: { state: 'unresolved' }, level: null, quantity: unknown }
			],
			completionRequires: [{ stage: 1, target: to('quest', '5'), conditional: false, quantity: amount(1) }],
			progressions: [],
			rewards: [[{ kind: 'target', target: to('item', '2'), conditional: false, quantity: amount(1) }]]
		},
		{
			type: 'quest',
			id: '5',
			giver: unknown,
			objectives: [],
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
		}
	],
	shops: [],
	texts: [
		...text('item', '1', 'name', 'Sample Reed', 'サンプルの葦'),
		...text('item', '2', 'name', 'Sample Lantern', 'サンプルの灯り'),
		...text('item', '2', 'description', 'An invented lantern.', null),
		...text('item', '2', 'label', 'Sample grade', 'サンプル等級', { kind: 'classification', position: 0 }),
		...text('character', '3', 'name', 'Sample Neighbour', 'サンプルの隣人'),
		...text('quest', '4', 'name', 'Sample Errand', 'サンプルの用事'),
		...text('quest', '4', 'hint', 'Gather reeds.', '葦を集める。', { kind: 'objective', position: 0 }),
		...text('quest', '5', 'name', 'Sample Visit', 'サンプルの訪問'),
		...text('collection', '6', 'name', 'Sample Set', 'サンプルのセット')
	]
};
