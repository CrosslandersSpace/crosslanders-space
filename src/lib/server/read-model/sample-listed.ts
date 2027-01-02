import type { ListedEntity } from '../../contracts/listed.ts';
import { NAME_GAP } from '../../contracts/name-gap.ts';
import type { EntityRef, LabelRef, LabelRow, Slot, Target, TextRow } from '../../contracts/web.ts';

/** Invented, like everything in `sample.ts`. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const word = (label: number): LabelRef => ({ state: 'resolved', label });
const thing = (id: string, value: number | null): Slot => ({
	kind: 'target',
	target: to('item', id),
	conditional: false,
	tags: [],
	quantity: value === null ? { state: 'not_given' } : { state: 'given', value }
});
const open = { availability: 'not_read', schedule: 'not_read', targetQuantity: 'not_marked' } as const;
const counted = ['target_number_not_marked'] as const;
const place = (category: number, position: number, options: LabelRef[]) => ({ category: word(category), button: null, position, options, numbers: 'given_not_understood' as const });

export const sampleListed: ListedEntity[] = [
	{
		type: 'shared_goal', id: '61', nameState: 'confirmed_source', described: true,
		contribution: { state: 'candidate', value: { condition: thing('1', null), second: null, expression: null, numbers: 'given_not_understood' }, reasons: [...counted] },
		rewards: { state: 'candidate', value: [thing('2', 5)], reasons: ['server_award_unverified'] },
		bounties: [to('bounty', '63')],
		sameName: [{ target: to('shared_goal', '62'), differsIn: ['numbers'] }],
		...open
	},
	{
		type: 'shared_goal', id: '62', nameState: 'confirmed_source', described: true,
		contribution: {
			state: 'candidate',
			value: {
				condition: { kind: 'condition', tags: [{ role: 'any', state: 'resolved', label: 2 }], matches: null, quantity: { state: 'not_given' } },
				second: thing('2', null), expression: 'given_not_understood', numbers: 'given_not_understood'
			},
			reasons: [...counted]
		},
		rewards: { state: 'unknown', value: null, reasons: ['reward_table_not_in_config'] },
		bounties: [],
		sameName: [{ target: to('shared_goal', '61'), differsIn: ['numbers'] }],
		...open
	},
	{
		type: 'bounty', id: '63', nameState: 'confirmed_source', described: false,
		statedPeriods: [{ period: 'daily', meaning: 'comes_again', about: 'beacon_offering' }],
		goal: { state: 'candidate', value: { goal: to('shared_goal', '61'), numbers: null, limits: { perDay: 3, second: true } }, reasons: ['time_of_overall_limit_not_known'] },
		rewards: { state: 'candidate', value: [thing('2', 1)], reasons: ['server_award_unverified'] },
		...open
	},
	{
		type: 'control', id: '64', nameState: 'confirmed_source',
		keys: { state: 'confirmed_source', value: [{ device: 'keyboard', key: 'space' }, { device: 'keyboard', key: 'g' }, { device: 'gamepad', key: 'face_bottom' }], reasons: [] },
		onBindingScreen: true, context: 'not_named', press: 'not_named', platform: 'not_given'
	},
	{
		type: 'control', id: '65', nameState: 'confirmed_source',
		keys: { state: 'not_observed', value: null, reasons: ['no_default_key'] },
		onBindingScreen: null, context: 'not_named', press: 'not_named', platform: 'not_given'
	},
	{
		type: 'setting', id: '66', described: true,
		places: { state: 'confirmed_source', value: [place(61, 0, [word(62), word(63)])], reasons: [] },
		first: 'not_named', platform: 'not_given'
	},
	{
		type: 'setting', id: '67', described: false,
		places: { state: 'confirmed_source', value: [place(61, 1, [word(64), { state: 'not_given' }])], reasons: ['option_without_text_key'] },
		first: 'not_named', platform: 'not_given'
	},
	{ type: 'sign', id: '68', titled: true, texts: [word(65)], location: 'not_read' },
	{ type: 'sign', id: '69', titled: false, texts: [word(66)], location: 'not_read' },
	{ type: 'chat_expression', id: '70', texts: [word(67), word(68)], choice: 'not_named', emote: 'not_decided' }
];

const both = (type: EntityRef['type'], id: string, field: TextRow['field'], en: string, ja: string): TextRow[] =>
	(['en', 'ja'] as const).map((locale) => ({ ref: { type, id }, part: null, field, locale, text: locale === 'en' ? en : ja }));
export const sampleListedTexts: TextRow[] = [
	...['61', '62'].flatMap((id) => [
		...both('shared_goal', id, 'name', 'Sample Harvest', 'サンプルの収穫'),
		...both('shared_goal', id, 'description', 'Bring 40 sample things together.', 'みんなで40個のサンプルを集めよう。')
	]),
	...both('bounty', '63', 'name', 'Sample Request', 'サンプルの依頼'),
	...both('control', '64', 'name', 'Sample Jump', 'サンプルジャンプ'),
	...both('control', '65', 'name', 'Sample Wave', 'サンプルのあいさつ'),
	...both('setting', '66', 'name', 'Sample Shadows', 'サンプルの影'),
	...both('setting', '66', 'description', 'How shadows look.', '影の表示方法。'),
	...both('setting', '67', 'name', 'Sample Window', 'サンプルのウィンドウ'),
	...both('sign', '68', 'title', 'Sample Notice Board', 'サンプルの掲示板')
];
const label = (n: number, en: string, ja: string | null): LabelRow[] => [
	{ label: n, locale: 'en', text: en },
	...(ja === null ? [] : [{ label: n, locale: 'ja' as const, text: ja }])
];
export const sampleListedLabels: LabelRow[] = [
	...label(61, 'Sample Display', 'サンプルの表示'),
	...label(62, 'Soft', 'やわらかい'),
	...label(63, 'Sharp', 'くっきり'),
	...label(64, '640x480', '640x480'),
	...label(65, 'The kite day is on the hill.', '凧の日は丘の上で。'),
	...label(66, 'Mind the kites.', null),
	...label(67, 'Hello there!', 'やあ!'),
	...label(68, 'Good day!', 'こんにちは!'),
	...label(69, 'A stone! For me?', '石!私に?'),
	...label(70, 'It is warm.', 'あたたかい。'),
	...label(71, 'Upper Mill', '上の水車小屋'),
	...label(72, 'Sample shown word', 'サンプルの表示語'),
	...label(74, 'No room for samples', 'サンプルを置く場所がありません'),
	...label(75, `Only ${NAME_GAP.en} samples fit in here.`, `置けるサンプルは${NAME_GAP.ja}個までです。`)
];
