import type { DISCOVERED_BY, SeenWhat } from './contracts/seen.ts';
import { capital, statesEn, statesJa } from './messages-states.ts';

type About = 'objective' | 'entry' | 'text' | 'thing' | 'level';

/** Interface texts about what somebody saw in the game, beside what the game files say. `{of}`: a link to the other thing. `{level}`: a number. */
export const seenEn = {
	/** Heading for answers that no other part of the page is about. */
	title: 'Seen in the game',
	/** Before an answer. */
	checked: `${capital(statesEn.checked)}`,
	conflict: `${capital(statesEn.conflict)}`,
	inGame: 'seen in the game',
	inFiles: 'in the game files',
	ask: {
		works_as_text_says: 'It works as the text says',
		on_floor: 'It can be put on the floor',
		on_wall: 'It can be put on a wall',
		on_ceiling: 'It can be put on a ceiling',
		on_table: 'It can be put on a table',
		at_waystation: 'It can be put at the waystation',
		footprint_width: 'Width in cells',
		footprint_depth: 'Depth in cells',
		same_speed_as: 'It is as fast as {of}',
		stated_source: 'Where it comes from, in the words of the game',
		one_player_can_harvest: 'One player alone can gather it',
		more_with_two_players: 'It gives more when two players gather it',
		can_be_gifted: 'It can be given as a gift',
		can_be_sold: 'It can be sold',
		back_next_day: 'It is there again on the next day',
		can_be_given: 'It can be given to a friend of level {level}',
		points_added: 'Points that are added',
		target_number: 'Number that this objective asks for',
		shown_number: 'Number that is shown for this objective',
		learned_recipe: 'Recipe that is learned',
		offered_right_after: 'It is offered right after {of}',
		offered: 'It is offered at level {level} with {of}',
		shown_in_game: 'It is shown in the game',
		usable_as_member: 'It is open to a member of the Cozy Club',
		shown_at_station: 'It is shown in the menu of {of}',
		reward_quantity: 'Quantity of this reward',
		discovered_by: 'It is discovered by',
		is_there: '{of} is at this place',
		level_points: 'Points of level {level}',
		between_players: 'These are levels of a friendship between players',
		unlocked: '{of} is unlocked at level {level}',
		awarded_quantity: 'Quantity that a player gets'
	} satisfies Record<SeenWhat, string> as Record<SeenWhat, string>,
	/** In the place of a link to a thing that is open. */
	something: 'something (which one is not confirmed)',
	yes: 'yes',
	no: 'no',
	noNumber: 'no number is shown',
	discovered: { entering_area: 'entering its area', interacting: 'interacting with it' } satisfies Record<(typeof DISCOVERED_BY)[number], string> as Record<(typeof DISCOVERED_BY)[number], string>,
	quoted: (words: string) => `“${words}”`,
	/** `days`: of the reports, which is not when it was seen. */
	reported: (days: string) => `(reported on ${days})`,
	between: '; ',
	end: '.',
	filesDiffer: 'The game files and what was seen in the game do not agree. Which one holds is not confirmed.',
	seenDiffer: 'What was seen in the game does not agree. Which answer holds is not confirmed.',
	hiddenDiffer: 'The game files or another report say something else, which this page does not have. Which one holds is not confirmed.',
	about: { objective: 'this objective', entry: 'this entry', text: 'this text', thing: 'what is named here', level: 'this level' } satisfies Record<About, string> as Record<About, string>,
	only: (about: string[]) => `This is only about ${about.join(' and ')}.`,
	/** Below a part that says in general what is open. */
	exception: 'What is called not confirmed here does not include what was checked in the game.',
	partly: 'The game files have several settings for this item. What was seen is about some of them only.',
	/** What an answer leaves open that a reader could take from it. */
	open: {
		offered_right_after: 'Whether that quest is a condition for this one is not confirmed.',
		offered: 'Whether there are other conditions is not confirmed.',
		shown_at_station: 'Why it was not shown is not confirmed.'
	}
};

export const seenJa: typeof seenEn = {
	title: 'ゲーム内で見た内容',
	checked: statesJa.checked,
	conflict: statesJa.conflict,
	inGame: 'ゲーム内で見た内容',
	inFiles: 'ゲームデータの記載',
	ask: {
		works_as_text_says: '文章のとおりに使える',
		on_floor: '床に置ける',
		on_wall: '壁に付けられる',
		on_ceiling: '天井に付けられる',
		on_table: '机の上に置ける',
		at_waystation: '拠点に置ける',
		footprint_width: '幅(マス)',
		footprint_depth: '奥行(マス)',
		same_speed_as: '{of}と同じ速さ',
		stated_source: 'ゲーム内に表示される入手方法',
		one_player_can_harvest: '1人で採取できる',
		more_with_two_players: '2人で採取すると多く手に入る',
		can_be_gifted: 'ギフトとして渡せる',
		can_be_sold: '売却できる',
		back_next_day: '翌日に再び現れる',
		can_be_given: 'レベル{level}のフレンドに渡せる',
		points_added: '加算されるポイント',
		target_number: 'この目標で必要な数',
		shown_number: 'この目標に表示される数',
		learned_recipe: '習得するレシピ',
		offered_right_after: '{of}の直後に提示される',
		offered: '{of}のレベル{level}で提示される',
		shown_in_game: 'ゲーム内に表示される',
		usable_as_member: 'Cozy Clubの会員が利用できる',
		shown_at_station: '{of}のメニューに表示される',
		reward_quantity: 'この報酬の数',
		discovered_by: '発見の方法',
		is_there: 'この場所に{of}がある(いる)',
		level_points: 'レベル{level}のポイント',
		between_players: 'プレイヤー同士のフレンドのレベルである',
		unlocked: 'レベル{level}で{of}が解放される',
		awarded_quantity: 'プレイヤーが受け取る数'
	},
	something: 'ある対象(どれかは未確認)',
	yes: 'はい',
	no: 'いいえ',
	noNumber: '数の表示なし',
	discovered: { entering_area: '範囲に入る', interacting: '対象を調べる' },
	quoted: (words) => `「${words}」`,
	reported: (days) => `(報告日: ${days})`,
	between: '、',
	end: '。',
	filesDiffer: 'ゲームデータの記載と、ゲーム内で見た内容が一致していません。どちらが正しいかは未確認です。',
	seenDiffer: 'ゲーム内で見た内容が一致していません。どの回答が正しいかは未確認です。',
	hiddenDiffer: 'ゲームデータまたは別の報告に、このページにはない異なる内容があります。どちらが正しいかは未確認です。',
	about: { objective: 'この目標', entry: 'この項目', text: 'この文章', thing: 'ここに挙げた対象', level: 'このレベル' },
	only: (about) => `${about.join('と')}についてだけの内容です。`,
	exception: 'ここで未確認としている内容に、ゲーム内で確認済みの内容は含まれません。',
	partly: 'ゲームデータにはこのアイテムの設定が複数あります。見た内容は、その一部についてのものです。',
	open: {
		offered_right_after: 'そのクエストが条件かどうかは未確認です。',
		offered: 'ほかに条件があるかどうかは未確認です。',
		shown_at_station: '表示されなかった理由は未確認です。'
	}
};
