import type { Locale } from './contracts/locales.ts';

const en = {
	site: "Crosslanders' Space",
	unofficial: 'Unofficial fan project. Internal development shell.',
	language: 'Language',
	chooseLanguage: 'Choose a language',
	home: 'Home',
	notTranslated: 'The interface is not translated into this language yet and is shown in English.',
	axes: { guide: 'Guide', items: 'Item catalog', gallery: 'Gallery', community: 'Community' },
	notConnected: 'This page exists, but no content is connected to it yet.',
	sampleData: 'Invented sample data. It says nothing about the game.',
	unknown: 'Not confirmed',
	quantityUnknown: 'quantity not confirmed',
	noInformation: 'No confirmed information. This does not mean there is none.',
	notFound: 'No published information was found for this address.',
	failed: 'This page cannot be shown right now.',
	choice: (n: number) => `one of ${n} options (not listed yet)`,
	condition: 'anything that meets a condition (not listed yet)',
	conditional: 'a further condition applies',
	candidate: 'possible through a condition',
	description: 'Description',
	acquisition: 'How to get it',
	uses: 'Uses',
	sell: 'Selling gives',
	costs: 'Cost',
	giver: 'Given by',
	acceptance: 'Conditions to accept',
	objectives: 'Objectives',
	stage: 'Stage',
	completion: 'Quests that completion refers to',
	rewards: 'Rewards',
	gifts: 'Gifts',
	collections: 'Collections in the game',
	contents: 'Contents',
	unnamed: (n: number) => `${n} more without a confirmed name`,
	method: {
		buy: 'Buy',
		reward_table: 'Reward',
		craft: 'Craft',
		level_reward: 'Level reward',
		recipe_bundle: 'Recipe bundle',
		quest_reward: 'Quest reward',
		level_unlock: 'Level unlock'
	},
	use: { quest: 'Quest', craft: 'Crafting', buy: 'Payment', gift: 'Gift' },
	preference: { favorite: 'Favorite', like: 'Likes', dislike: 'Dislikes' }
};

export type Messages = typeof en;

const ja: Messages = {
	site: 'Crosslanders’ Space',
	unofficial: '非公式のファンプロジェクトです。内部開発用の画面です。',
	language: '言語',
	chooseLanguage: '言語を選ぶ',
	home: 'ホーム',
	notTranslated: 'この言語の画面表示はまだありません。英語で表示しています。',
	axes: { guide: 'ガイド', items: 'アイテム図鑑', gallery: 'ギャラリー', community: 'コミュニティ' },
	notConnected: 'このページには、まだ内容が接続されていません。',
	sampleData: '架空のサンプルデータです。実際のゲームの内容ではありません。',
	unknown: '未確認',
	quantityUnknown: '数量未確認',
	noInformation: '確認できた情報がありません。「存在しない」という意味ではありません。',
	notFound: 'このアドレスで公開されている情報は見つかりませんでした。',
	failed: '現在このページを表示できません。',
	choice: (n) => `${n}種類のうちいずれか(内訳は未掲載)`,
	condition: '条件に合うもの(条件は未掲載)',
	conditional: 'ほかにも条件があります',
	candidate: '条件による候補',
	description: '説明',
	acquisition: '入手方法',
	uses: '用途',
	sell: '売却で得られるもの',
	costs: '必要なもの',
	giver: '依頼主',
	acceptance: '受注条件',
	objectives: '目標',
	stage: '段階',
	completion: '完了条件が参照するクエスト',
	rewards: '報酬',
	gifts: 'ギフト',
	collections: 'ゲーム内の収集分類',
	contents: '内容',
	unnamed: (n) => `ほかに名称未確認が${n}件`,
	method: {
		buy: '購入',
		reward_table: '報酬',
		craft: '制作',
		level_reward: 'レベル報酬',
		recipe_bundle: 'レシピセット',
		quest_reward: 'クエスト報酬',
		level_unlock: 'レベルによる解放'
	},
	use: { quest: 'クエスト', craft: '制作', buy: '支払い', gift: 'ギフト' },
	preference: { favorite: '大好き', like: '好き', dislike: '苦手' }
};

export const MESSAGES = { en, ja };

/** A language without its own interface text uses English and says so. */
export function messagesFor(locale: Locale): {
	messages: Messages;
	language: 'en' | 'ja';
	fallback: boolean;
} {
	const own = locale === 'ja' || locale === 'en';
	const language = own ? locale : 'en';
	return { messages: MESSAGES[language], language, fallback: !own };
}
