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
	buys: 'In shops',
	unlocks: 'Learn and unlock',
	/** Above the quests, which only say what is different. */
	always: 'Every friend quest gives',
	/** Opened by a number of things in shops: which of them a level brings is not known. */
	goods: 'Sold here',
	goodsNote: 'The game files do not say from which level each can be bought, or whether there are more.',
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
	buys: '買える',
	unlocks: '覚える・使える',
	always: 'フレンドクエストならどれでも',
	goods: 'このお店の品',
	goodsNote: 'どれがどのレベルからか、ほかにもあるかは、ゲームデータにありません。',
	find: '人物の名前',
	nobody: 'この名前の人物はいません。',
	loose: 'フレンドクエスト（レベル未確認）',
	finished: '終えるともらえる',
	more: (n) => `ほか${n}`,
	others: 'そのほかの人物'
};
