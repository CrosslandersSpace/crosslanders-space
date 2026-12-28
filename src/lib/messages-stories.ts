/** Interface texts about the residents and the stories that the quests tell. Our own words. */
export const storiesEn = {
	main: 'The main story',
	mainLine: (n: number) => `${n === 1 ? '1 quest' : `${n} quests`}, to read again with the dialogue`,
	residents: 'Residents',
	residentsLine: 'Choose somebody to meet them and to read their story.',
	spirits: (n: number) => `Spirits (${n})`,
	facts: 'Look it up',
	story: 'Story',
	closed: 'Titles and dialogue give the story away. Open only as far as you have played.',
	from: { path: 'The first quests', levels: 'At the levels of', open: 'Place in the story not confirmed' },
	path: 'In the order that the game’s guidance suggests.',
	levels: 'In the order of the levels that list them. Whether a quest can be accepted at its level is not confirmed.',
	open: 'No order was found in the game files. They are listed by name.',
	dialogue: 'Read the dialogue',
	none: 'no dialogue to show',
	record: 'Gifts, levels and more',
	others: 'All quests of this character',
	all: 'To the world and everybody in it'
};
export const storiesJa: typeof storiesEn = {
	main: 'メインの物語',
	mainLine: (n) => `クエスト${n}件。会話も読み返せます`,
	residents: '住人',
	residentsLine: '選ぶと、紹介と物語を読めます。',
	spirits: (n) => `精霊 (${n})`,
	facts: '調べる',
	story: '物語',
	closed: '題名と会話には、物語の内容が含まれます。遊んだ所まで開いてください。',
	from: { path: 'はじめのクエスト', levels: 'レベルに載っているクエスト:', open: '物語の中の位置が未確認のクエスト' },
	path: 'ゲームの案内がすすめる順です。',
	levels: 'クエストが載っているレベルの順です。そのレベルで受けられるかは未確認です。',
	open: '確認したゲームデータでは、順番が見つかっていません。名称順に並べています。',
	dialogue: '会話を読む',
	none: '表示できる会話なし',
	record: 'ギフトやレベルなどの情報',
	others: 'この人物のクエストをすべて見る',
	all: '世界と住人の一覧へ'
};
