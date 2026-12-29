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
	/** Opened by a number of things in shops. The server of the game decides which of them a level brings, so no release can say it. */
	goods: 'Sold here',
	goodsNote: 'We don’t know yet which item comes at which level.',
	find: 'Find somebody',
	nobody: 'Nobody here has this name.',
	/** Friend quests that no level lists. */
	loose: 'Friend quests, level not confirmed',
	finished: 'For finishing it',
	/** Of badges, in the fold for what is not certain. */
	usable: 'A badge at a level can probably be used from that level on. How to get it is not known from this.',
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
	goodsNote: 'どの品がどのレベルで増えるかは、まだ分かっていません。',
	find: '人物の名前',
	nobody: 'この名前の人物はいません。',
	loose: 'フレンドクエスト（レベル未確認）',
	finished: '終えるともらえる',
	usable: 'レベルにあるバッジは、そのレベルから使えるようになると考えられます。手に入れ方は、ここからは分かりません。',
	more: (n) => `ほか${n}`,
	others: 'そのほかの人物'
};
