import type { FactField, GuidePlace, WorldTopic } from './contracts/articles.ts';
import { capital, statesEn, statesJa } from './messages-states.ts';
import type { ShownBlock, TranslationState } from './server/editorial/show.ts';

/** Interface texts around the articles. The articles themselves are written and approved by the editors. */
type ArticleMessages = {
	places: Record<GuidePlace, string>;
	choose: string;
	chooseNote: string;
	all: string;
	before: string;
	after: string;
	around: string;
	topics: string;
	/** To lists that are narrowed already. */
	ways: Record<'title' | 'note' | 'main' | 'completion' | 'recipe' | 'map', string> & { controls: (input: string) => string };
	none: string;
	noneAbout: (titles: string) => string;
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
	allArticles: string;
	/** At the place of the world on the front page. */
	shelfLoading: string;
	shelfFailed: string;
};
export const articlesEn: ArticleMessages = {
	places: {
		first_house: 'The first house',
		practice: 'The place to practise',
		arrival: 'The land of arrival',
		village: 'The village',
		wilderness: 'The wilderness',
		station: 'The station',
		ways_to_play: 'Ways to play'
	},
	choose: 'Where are you?',
	chooseNote: 'Your choice is not saved.',
	all: 'All places',
	before: 'Before',
	after: 'After',
	around: 'Other places',
	topics: 'What are you looking for?',
	ways: {
		title: 'Straight to a list',
		note: 'These lists come from the game files. Their order is not an order stated by the game.',
		main: 'Main quests',
		completion: 'Quests that others need to be completed',
		recipe: 'Quests that may unlock a recipe',
		map: 'How quests are connected, as a drawing and a list',
		controls: (input) => `Tutorials: ${input}`
	},
	none: 'There is no approved article yet.',
	noneAbout: (titles) => `There is no approved article yet about: ${titles}`,
	sample: 'Invented sample article. It says nothing about the game.',
	revision: (n) => `Revision ${n}`,
	translation: {
		original: () => 'Original',
		translated: () => 'Translated from Japanese',
		outdated: (language) => `The translation is not up to date yet. Shown in: ${language}`,
		missing: (language) => `Not translated yet. Shown in: ${language}`
	},
	inReview: {
		changed: 'The game data for this part has changed. The part is being checked.',
		gone: 'The current data does not have what this part is about. The part is being checked.'
	},
	unreachable: 'The articles cannot be reached right now. This says nothing about their content. Please try again later.',
	field: {
		'quest.giver': 'Given by',
		'quest.accept_condition': 'Conditions to accept',
		'quest.completion_requires': 'Needed to complete it',
		'quest.objectives': 'Objectives',
		'recipe.materials': 'Materials'
	},
	fromData: 'From the current game data',
	noValue: { unknown: capital(statesEn.unknown), not_read: `Something is stated, but it has ${statesEn.notInterpreted}`, not_given: `${capital(statesEn.notStated)} in the game files` },
	story: 'The story leads on',
	storyNote: 'Said by the editors. No condition of the game.',
	unconfirmed: 'This part is not confirmed.',
	orderUnconfirmed: 'Whether the story goes on in this order is not confirmed.',
	topic: { overview: 'Overview', people: 'People', places: 'Places', spirits: 'Spirits', themes: 'Themes' },
	worldNote: 'Written by the editors. The order of the parts is not an order stated by the game.',
	howFar: 'How much of the story?',
	noSpoilers: 'No spoilers',
	howFarNote: 'Each choice includes the ones before it. Your choice is not saved.',
	allArticles: 'All articles',
	shelfLoading: 'Fetching what there is to read…',
	shelfFailed: 'The articles could not be loaded. The page about the world may still work.',
};
export const articlesJa: ArticleMessages = {
	places: {
		first_house: '最初の家',
		practice: '練習の場所',
		arrival: '到着の地',
		village: '村',
		wilderness: '荒野',
		station: '拠点',
		ways_to_play: '遊び方いろいろ'
	},
	choose: '今どこにいますか',
	chooseNote: '選んだ場所は保存されません。',
	all: 'すべての場所',
	before: '前',
	after: '後',
	around: 'ほかの場所',
	topics: '知りたいことから探す',
	ways: {
		title: '一覧から探す',
		note: 'ゲームデータから作った一覧です。並びは、ゲームが示す順序ではありません。',
		main: 'メインクエスト',
		completion: 'ほかのクエストの完了に必要なクエスト',
		recipe: 'レシピの解放につながるクエスト',
		map: 'クエストのつながり (図と一覧)',
		controls: (input) => `チュートリアル: ${input}`
	},
	none: '承認済みの記事はまだありません。',
	noneAbout: (titles) => `承認済みの記事がまだないもの: ${titles}`,
	sample: '架空の見本記事です。実際のゲームの内容ではありません。',
	revision: (n) => `第${n}版`,
	translation: {
		original: () => '原文',
		translated: () => '日本語からの翻訳',
		outdated: (language) => `翻訳は最新版に未対応です。表示中の言語: ${language}`,
		missing: (language) => `未翻訳です。表示中の言語: ${language}`
	},
	inReview: {
		changed: 'この部分に関わるゲームデータが変わったため、内容を確認中です。',
		gone: 'この部分で扱う対象が現在のデータにないため、内容を確認中です。'
	},
	unreachable: '現在記事を取得できません。記事の内容とは関係ありません。時間をおいてもう一度お試しください。',
	field: {
		'quest.giver': '依頼主',
		'quest.accept_condition': '受注条件',
		'quest.completion_requires': '完了に必要なもの',
		'quest.objectives': '目標',
		'recipe.materials': '材料'
	},
	fromData: '現在のゲームデータより',
	noValue: { unknown: statesJa.unknown, not_read: `記載はありますが、内容を${statesJa.notInterpreted}`, not_given: 'ゲームデータに記載がありません' },
	story: '物語の続き',
	storyNote: '編集者による案内です。ゲーム内の条件ではありません。',
	unconfirmed: 'この部分は未確認です。',
	orderUnconfirmed: '物語がこの順に続くかどうかは未確認です。',
	topic: { overview: '概要', people: '人物', places: '地名', spirits: '精霊', themes: '物語のテーマ' },
	worldNote: '編集者による記事です。掲載順は、ゲームが示す順序ではありません。',
	howFar: '物語をどこまで表示しますか',
	noSpoilers: 'ネタバレなし',
	howFarNote: '選んだところより前の内容も表示します。選択は保存されません。',
	allArticles: 'すべての記事',
	shelfLoading: '読み物を探しています…',
	shelfFailed: '読み物を読み込めませんでした。下のリンクから世界のページを開けます。',
};
