import type { DialogueLine, DialogueText, DialogueTextRow, WebDialogue } from '../../contracts/dialogue.ts';

/** Invented conversations that show every state. */
const say = (text: number, speaker: number | null, more: Partial<DialogueLine> = {}) => ({ text, speaker, after: 'next_line', ...more }) as DialogueLine;

export const sampleDialogues: WebDialogue[] = [
	{
		quest: '4',
		speakers: [{ state: 'resolved', ref: { type: 'character', id: '3' }, label: null }, { player: true }, { state: 'unresolved', label: { state: 'resolved', label: 3 } }],
		texts: 14,
		conversations: [
			{
				objective: 0,
				stage: 0,
				ordered: true,
				versions: [
					{
						start: 0,
						blocks: [
							[
								say(0, 0),
								say(1, 0, {
									after: 'choice',
									options: [
										{ text: 2, speaker: 1, to: 1 },
										{ text: 3, speaker: 1, to: 2 },
										{ text: 4, speaker: 1, to: null }
									]
								} as Partial<DialogueLine>)
							],
							[say(5, 0, { after: 'block', to: 3 } as Partial<DialogueLine>), say(6, 0, { after: 'end', notReached: true })],
							[say(7, 0, { effect: true }), say(8, 2, { after: 'block', to: 3 } as Partial<DialogueLine>)],
							[say(9, 0, { after: 'end' })]
						]
					}
				]
			},
			{
				objective: 1,
				stage: 1,
				ordered: false,
				versions: [
					{ start: null, blocks: [[say(10, null, { after: 'not_confirmed' })], [say(11, 0, { after: 'end' })]] },
					{ start: 0, blocks: [[say(12, 0), say(13, 0, { after: 'end' })]] },
					{ start: null, blocks: null }
				]
			}
		]
	},
	{
		quest: '5',
		speakers: [{ state: 'resolved', ref: { type: 'character', id: '3' }, label: { state: 'resolved', label: 3 } }],
		texts: 1,
		conversations: [{ objective: 0, stage: null, ordered: false, versions: [{ start: 0, blocks: [[say(0, 0, { after: 'end' })]] }] }]
	}
];

const row = (quest: string, locale: 'en' | 'ja', texts: (DialogueText | null)[]): DialogueTextRow => ({ quest, locale, texts });
export const sampleDialogueTexts: DialogueTextRow[] = [
	row('4', 'en', [
		['Invented greeting, ', { is: 'player_name' }, '!'],
		'Shall we count the invented pebbles?',
		'Yes, one by one.',
		'Only the round ones.',
		'Another time.',
		'Then let us begin with the smallest.',
		'An invented line that nothing leads to.',
		['The round ones roll. Ask ', { is: 'player_forms', forms: ['him', 'her', 'them'] }, '.'],
		'I am only an invented echo.',
		['Press ', { is: 'button' }, ' and look at ', { is: 'picture' }, '.\nThat was all.'],
		'Nobody says who says this.',
		'An invented part of its own.',
		['Again with ', { is: 'gap' }, ' of them.'],
		null
	]),
	row('4', 'ja', [
		['架空のあいさつです、', { is: 'player_name' }, 'さん。'],
		'架空の小石を数えましょうか?',
		'はい、ひとつずつ。',
		'丸いものだけ。',
		null,
		'では、いちばん小さいものから。',
		'どこからもつながらない架空の行です。',
		'丸いものは転がります。',
		'わたしは架空のこだまです。',
		'これでおしまいです。',
		'だれの言葉かは書かれていません。',
		'離れたところにある架空の部分です。',
		'もう一度。',
		null
	]),
	row('5', 'en', ['An invented word from far away.'])
];
