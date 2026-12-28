import type { QuestionTopic } from './contracts/articles.ts';

/** Around the questions and answers. The questions of this site are articles; there are no words of players yet. */
type QuestionMessages = Record<'title' | 'lead' | 'ours' | 'oursNote' | 'topics' | 'source' | 'none' | 'players' | 'playersClosed' | 'playersWhy' | 'playersApart' | 'shelfLoading' | 'shelfFailed' | 'byUs' | 'whole', string> & { topic: Record<QuestionTopic, string> };
export const questionsEn: QuestionMessages = {
	title: 'Questions and answers',
	lead: 'What many ask, answered from the data of the game.',
	ours: 'Answered by this site',
	oursNote: 'We wrote these answers ourselves, from the texts and data in the game files. Below each one stands where it comes from. They are not words of the makers of the game, and not of players.',
	topics: 'Topics',
	source: 'Based on',
	none: 'There is no answer here yet.',
	players: 'Players ask, players answer',
	playersClosed: 'Not open yet',
	playersWhy: 'Asking and answering needs accounts and rules for living together. Neither is decided yet, so nothing can be sent here, and there are no questions of players.',
	playersApart: 'When it opens, the words of players will stand here, apart from the answers of this site.',
	shelfLoading: 'Getting the questions…',
	shelfFailed: 'The questions could not be loaded. The page of all questions may still work.',
	byUs: 'Written by this site from the data of the game.',
	whole: 'What it is based on',
	topic: {
		moving: 'Getting around',
		storm: 'Storms',
		gathering: 'Gathering and catching',
		things: 'Things, tools and money',
		people: 'Residents and quests',
		together: 'With other players',
		station: 'Your Waystation',
		screen: 'Menus and settings'
	}
};
export const questionsJa: QuestionMessages = {
	title: '質問広場',
	lead: 'よくある疑問に、ゲームのデータをもとに答えます。',
	ours: 'このサイトの解説',
	oursNote: 'ゲームファイルの文章とデータをもとに、このサイトが書いた答えです。それぞれの下に、もとにした情報があります。ゲームの開発元の言葉でも、プレイヤーの言葉でもありません。',
	topics: '話題',
	source: 'もとにした情報',
	none: 'まだ答えはありません。',
	players: 'プレイヤー同士の質問と回答',
	playersClosed: 'まだ開いていません',
	playersWhy: '質問や回答の投稿には、アカウントと利用のきまりが必要です。どちらもまだ決まっていないため、今は投稿できず、プレイヤーの質問もありません。',
	playersApart: '開いたときは、このサイトの解説とは分けて、ここにプレイヤーの言葉が並びます。',
	shelfLoading: '質問を集めています…',
	shelfFailed: '質問を読み込めませんでした。下のリンクから質問広場のページを開けます。',
	byUs: 'ゲームのデータをもとに、このサイトが書いた答えです。',
	whole: 'もとにした情報を見る',
	topic: {
		moving: '移動とスタミナ',
		storm: '嵐',
		gathering: '採取と捕獲',
		things: 'アイテム・道具・お金',
		people: '住民とクエスト',
		together: 'ほかのプレイヤーと',
		station: 'ウェイステーション',
		screen: 'メニューと設定'
	}
};
