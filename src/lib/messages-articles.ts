import type { FactField, WorldTopic } from './contracts/articles.ts';
import { capital, statesEn, statesJa } from './messages-states.ts';
import type { ShownBlock, TranslationState } from './server/editorial/show.ts';

/** Interface texts around the articles. The articles themselves are written and approved by the editors. */
type ArticleMessages = {
	/** To lists that are narrowed already. */
	ways: Record<'title' | 'note' | 'main' | 'completion' | 'recipe', string> & { controls: (input: string) => string };
	none: string;
	sample: string;
	revision: (n: number) => string;
	/** `language`: of the words that are shown instead. */
	translation: Record<TranslationState, (language: string) => string>;
	inReview: Record<Extract<ShownBlock, { kind: 'in_review' }>['because'], string>;
	/** The place of the articles does not answer. */
	unreachable: string;
	field: Record<FactField, string>;
	fromData: string;
	noValue: Record<'unknown' | 'not_read' | 'not_given', string>;
	story: string;
	storyNote: string;
	unconfirmed: string;
	orderUnconfirmed: string;
	topic: Record<WorldTopic, string>;
	worldNote: string;
	howFar: string;
	noSpoilers: string;
	howFarNote: string;
};
export const articlesEn: ArticleMessages = {
	ways: {
		title: 'Straight to a list',
		note: 'This is not the order in the game.',
		main: 'Main quests',
		completion: 'Quests that others need to be completed',
		recipe: 'Quests that may unlock a recipe',
		controls: (input) => `Tutorials: ${input}`
	},
	none: 'There is nothing to read here yet.',
	sample: 'Invented sample article. It says nothing about the game.',
	revision: (n) => `Revision ${n}`,
	translation: {
		original: () => 'Original',
		translated: () => 'Translated from Japanese',
		outdated: (language) => `The translation is not up to date yet. Shown in: ${language}`,
		missing: (language) => `Not translated yet. Shown in: ${language}`
	},
	inReview: {
		changed: 'The game has changed here. This part is being checked.',
		gone: 'This is no longer in the game. This part is being checked.'
	},
	unreachable: 'The articles cannot be reached right now. Please try again later.',
	field: {
		'quest.giver': 'Given by',
		'quest.accept_condition': 'Conditions to accept',
		'quest.completion_requires': 'Needed to complete it',
		'quest.objectives': 'Objectives',
		'recipe.materials': 'Materials'
	},
	fromData: 'From the game',
	noValue: { unknown: capital(statesEn.unknown), not_read: `Something is stated, but it has ${statesEn.notInterpreted}`, not_given: `${capital(statesEn.notStated)} in the game files` },
	story: 'The story leads on',
	storyNote: 'Written for this website. Not a condition of the game.',
	unconfirmed: 'This part is not confirmed.',
	orderUnconfirmed: 'Whether the story goes on in this order is not confirmed.',
	topic: { overview: 'Overview', people: 'People', places: 'Places', spirits: 'Spirits', themes: 'Themes' },
	worldNote: 'Written for this website.',
	howFar: 'How much of the story?',
	noSpoilers: 'No spoilers',
	howFarNote: 'It includes what comes before. Your choice is not saved.',
};
export const articlesJa: ArticleMessages = {
	ways: {
		title: '一覧から探す',
		note: 'ゲーム内の順序ではありません。',
		main: 'メインクエスト',
		completion: 'ほかのクエストの完了に必要なクエスト',
		recipe: 'レシピの解放につながるクエスト',
		controls: (input) => `チュートリアル: ${input}`
	},
	none: 'ここで読める記事は、まだありません。',
	sample: '架空の見本記事です。実際のゲームの内容ではありません。',
	revision: (n) => `第${n}版`,
	translation: {
		original: () => '原文',
		translated: () => '日本語からの翻訳',
		outdated: (language) => `翻訳は最新版に未対応です。表示中の言語: ${language}`,
		missing: (language) => `未翻訳です。表示中の言語: ${language}`
	},
	inReview: {
		changed: 'ゲームの内容が変わったため、この部分は確認中です。',
		gone: 'ゲームの現在の内容にないため、この部分は確認中です。'
	},
	unreachable: '現在記事を取得できません。時間をおいてもう一度お試しください。',
	field: {
		'quest.giver': '依頼主',
		'quest.accept_condition': '受注条件',
		'quest.completion_requires': '完了に必要なもの',
		'quest.objectives': '目標',
		'recipe.materials': '材料'
	},
	fromData: 'ゲームの内容より',
	noValue: { unknown: statesJa.unknown, not_read: `記載はありますが、内容を${statesJa.notInterpreted}`, not_given: 'ゲームデータに記載がありません' },
	story: '物語の続き',
	storyNote: 'このサイトの案内です。ゲーム内の条件ではありません。',
	unconfirmed: 'この部分は未確認です。',
	orderUnconfirmed: '物語がこの順に続くかどうかは未確認です。',
	topic: { overview: '概要', people: '人物', places: '地名', spirits: '精霊', themes: '物語のテーマ' },
	worldNote: 'このサイトの記事です。',
	howFar: '物語をどこまで表示しますか',
	noSpoilers: 'ネタバレなし',
	howFarNote: 'それより前の内容も表示します。選択は保存されません。',
};
