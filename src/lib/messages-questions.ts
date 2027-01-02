import type { QuestionTopic } from './contracts/articles.ts';

/** Around the questions and answers. The questions of this site are articles; there are no words of players yet. */
type QuestionMessages = Record<'title' | 'source' | 'none', string> & { topic: Record<QuestionTopic, string> };
export const questionsEn: QuestionMessages = {
	title: 'Questions',
	source: 'Based on',
	none: 'There is no answer here yet.',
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
	source: 'もとにした情報',
	none: 'まだ答えはありません。',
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
