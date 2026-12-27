import { statesEn, statesJa } from './messages-states.ts';

/** Interface texts about dyeing, numbers of gifts, texts about a state, and what is only a candidate of a quest. Our own words. */
export const detailsEn = {
	/** Of an item that takes dyes. */
	accepts: 'Dyes that it takes',
	accent: 'Dyes for its accent color',
	part: (n: number) => `Part ${n}`,
	partNote: 'The numbers of the parts are those of the game files. Which part is meant is not confirmed.',
	severalConditions: 'How several conditions combine is not confirmed.',
	/** Before the dye that it has when nobody has dyed it. */
	first: 'Dye at first',
	/** Of a dye. */
	dyeTags: 'Used as a dye. Its tags that conditions for dyes ask for',
	noDyeTags: 'Used as a dye. No condition for dyes asks for one of its tags.',
	/** Behind the reason for a missing value. */
	dyeOpen: 'Whether it can be dyed is not confirmed.',
	giftXp: 'Experience for gifts',
	/** Of the columns. */
	giftXpTag: 'Tag of the gift',
	giftXpBase: 'Normal',
	giftXpFavorite: 'Favorite gift',
	giftXpPercent: { like: 'Percentage for a liked gift', dislike: 'Percentage for a disliked gift' },
	giftXpNote: 'These are numbers of the game files. How they combine is not confirmed, so this site calculates nothing from them.',
	stateTexts: 'Texts about its state',
	stateTextsNote: 'They are only texts of the game files. None of them says how things are now.',
	stateList: (numbers: string) => `List ${numbers}`,
	stateLevels: (from: number, to: number) => (from === to ? `Level ${from}` : `Levels ${from} to ${to}`),
	recipes: 'Recipes as a reward',
	recipeUnknown: `which recipe it is, is ${statesEn.unknown}`,
	refresh: 'Refresh',
	refreshOpen: `time ${statesEn.unknown}`,
	/** Before the words below. */
	namedAs: 'Word in the game files',
	period: { one_time: '“once”', daily: '“daily”', weekly: '“weekly”', unknown: statesEn.unknown },
	/** Behind a speaker, before what the dialogue calls it. */
	calledInText: 'name in the text',
	calledNote: 'With a name in the text: the settings of the text do not say which one it is.',
	speakerUnknown: `speaker ${statesEn.unknown}`
};
export type DetailsMessages = typeof detailsEn;

export const detailsJa: DetailsMessages = {
	accepts: '使える染料',
	accent: 'アクセントカラーに使える染料',
	part: (n) => `部位${n}`,
	partNote: '部位の番号はゲームデータの値です。どの部位を指すかは未確認です。',
	severalConditions: '複数の条件をどう組み合わせるかは未確認です。',
	first: '初期の染料',
	dyeTags: '染料として使われます。染料の条件で指定されているタグ',
	noDyeTags: '染料として使われます。染料の条件で指定されているタグはありません。',
	dyeOpen: '染色できるかどうかは未確認です。',
	giftXp: 'ギフトの経験値',
	giftXpTag: 'ギフトのタグ',
	giftXpBase: '通常',
	giftXpFavorite: '「大好き」のギフト',
	giftXpPercent: { like: '「好き」のギフトの割合', dislike: '「苦手」のギフトの割合' },
	giftXpNote: 'ゲームデータ上の数値です。組み合わせ方は未確認のため、このサイトでは計算していません。',
	stateTexts: '状態についての文章',
	stateTextsNote: 'ゲームデータにある文章です。現在の状態を示すものではありません。',
	stateList: (numbers) => `一覧${numbers}`,
	stateLevels: (from, to) => (from === to ? `レベル${from}` : `レベル${from}〜${to}`),
	recipes: '報酬のレシピ',
	recipeUnknown: `どのレシピかは${statesJa.unknown}`,
	refresh: '更新',
	refreshOpen: `時刻は${statesJa.unknown}`,
	namedAs: 'ゲームデータ上の語',
	period: { one_time: '「1回」', daily: '「毎日」', weekly: '「毎週」', unknown: statesJa.unknown },
	calledInText: '文章での名前',
	calledNote: '「文章での名前」がある相手: 具体的に誰を指すかは、文章の設定では示されていません。',
	speakerUnknown: `話者は${statesJa.unknown}`
};
