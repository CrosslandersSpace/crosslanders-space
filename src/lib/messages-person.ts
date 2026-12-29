/** Words of the screen of a person. Pictures say the rest. */
export const personEn = {
	choose: 'Choose somebody',
	look: 'Who it is',
	facts: 'Friendship',
	tabs: { label: 'More about this person', levels: 'Friendship', about: 'Details' },
	/** The four kinds of a level. They are never one. */
	given: 'You get',
	quests: 'Quest',
	friendQuest: 'Friend quest',
	buys: 'New in shops',
	unlocks: 'Learn and unlock',
	/** Points of one level, and of all up to it. */
	points: (n: string) => `Points for this level: ${n}`,
	sum: (n: string) => `From the start: ${n}`,
	/** Friend quests that no level lists. */
	loose: 'Friend quests, level not confirmed',
	finished: 'For finishing it',
	more: (n: number) => `${n} more`,
	others: 'Everybody else'
};
export const personJa: typeof personEn = {
	choose: '人物を選ぶ',
	look: 'この人物',
	facts: 'フレンドレベル',
	tabs: { label: 'もっと見る', levels: 'フレンドレベル', about: 'くわしく' },
	given: 'もらえる',
	quests: 'クエスト',
	friendQuest: 'フレンドクエスト',
	buys: '買えるようになる',
	unlocks: '覚える・使える',
	points: (n) => `このレベルに必要: ${n}`,
	sum: (n) => `はじめからの合計: ${n}`,
	loose: 'フレンドクエスト（レベル未確認）',
	finished: '終えるともらえる',
	more: (n) => `ほか${n}`,
	others: 'そのほかの人物'
};
