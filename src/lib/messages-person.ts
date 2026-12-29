/** Words of the screen of a person. Pictures say the rest. */
export const personEn = {
	choose: 'Choose somebody',
	look: 'Who it is',
	facts: 'Friendship',
	tabs: { label: 'More about this person', levels: 'Friendship', about: 'About this person', shop: 'Person and shop' },
	/** The four kinds of a level. They are never one. */
	given: 'You get',
	quests: 'Quest',
	friendQuest: 'Friend quest',
	buys: 'New in shops',
	unlocks: 'Learn and unlock',
	/** Above the quests, which only say what is different. */
	always: 'Every friend quest gives',
	find: 'Find somebody',
	nobody: 'Nobody here has this name.',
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
	tabs: { label: 'もっと見る', levels: 'フレンドレベル', about: 'この人物について', shop: '人物とお店' },
	given: 'もらえる',
	quests: 'クエスト',
	friendQuest: 'フレンドクエスト',
	buys: '買えるようになる',
	unlocks: '覚える・使える',
	always: 'フレンドクエストならどれでも',
	find: '人物の名前',
	nobody: 'この名前の人物はいません。',
	loose: 'フレンドクエスト（レベル未確認）',
	finished: '終えるともらえる',
	more: (n) => `ほか${n}`,
	others: 'そのほかの人物'
};
