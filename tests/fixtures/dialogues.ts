/** Adds invented conversations of quest 31, as the builder of the exports writes them. */
import type { Fixture } from './package.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
const speaks = (key: string | null, speaker: number | null, more: Row = {}): Row => ({ key, speaker, after: 'next_line', ...more });
const answer = (key: string, more: Row = {}): Row => ({ key, speaker: 0, condition: 'player_choice', after: 'not_confirmed', ...more });
const version = (blocks: Row[][] | null, start: number | null = 0, condition = 'none'): Row => ({ condition, start, blocks: blocks && blocks.map((lines) => ({ lines })) });
const talk = (objective: string, stage: number | null, confirmed: boolean, versions: Row[]): Row => ({ objective, stage, order: 1, order_state: confirmed ? 'confirmed' : 'not_confirmed', versions });

export const dialogueOf = (f: Fixture) => f.datasets.dialogues![0]!;
export const wordsOf = (f: Fixture, locale: string) => f.datasets[`dialogue_texts/${locale}`]![0]!;

export function withDialogues(f: Fixture, before: (f: Fixture) => void = () => {}): void {
	before(f);
	f.datasets.dialogues = [
		{
			...claim('confirmed_source', {}, ['order_not_in_config'], 'resolved'),
			id: 31,
			order_in_stage: 'not_given',
			speakers: [
				{ type: 'player' },
				{ type: 'character', reference_state: 'resolved', ref: { dataset: 'characters', id: 21, field: 'name' }, label: { dataset: 'speakers', id: 'IntSpeaker', field: 'text' } },
				{ type: null, reference_state: 'unresolved', ref: null, label: null }
			],
			text_args: ['int_arg'],
			conversations: [
				talk('int_objective_1', 0, true, [
					version([
						[speaks('IntSay_1', 1), speaks('IntSay_2', 1, { after: 'choice', options: [answer('IntSay_3', { after: 'block', to: 1 }), answer('IntSay_4')] }), speaks('IntSay_5', 2, { effect: 'not_defined', after: 'end' })],
						[speaks('IntSay_6', 1, { after: 'block', to: 0 }), speaks('IntSay_1', null, { after: 'end', not_reached: true })]
					])
				]),
				talk('int_objective_2', null, false, [version([[speaks(null, null, { after: 'not_confirmed' })]], null, 'unknown'), version(null, null, 'unknown')])
			]
		}
	];
	for (const [locale, of] of [['en', ''], ['ja', '(架空)']] as const) {
		f.datasets[`localization/${locale}`]!.push({ dataset: 'speakers', id: 'IntSpeaker', field: 'text', key: 'IntSpeaker', text: `Old voice${of}` });
		f.datasets[`dialogue_texts/${locale}`] = [
			{
				id: 31,
				texts: {
					IntSay_1: `<i>Hello</>, {playerName}${of}`,
					IntSay_2: `Ask {playerGender}|gender(him, her, them)${of}`,
					IntSay_3: `Count {int_arg} pebbles${of}`,
					IntSay_4: `Look at <img id="int_picture"/>${of}`,
					IntSay_5: 'TEMP',
					...(locale === 'en' && { IntSay_6: 'Only in one language.' })
				},
				text_states: {}
			}
		];
	}
}
