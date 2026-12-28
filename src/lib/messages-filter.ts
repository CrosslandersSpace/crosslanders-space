import { statesEn, statesJa } from './messages-states.ts';

/** Interface texts about narrowing the lists of the guide pages and the ways between them. */
export const filterEn = {
	title: 'Narrow this list',
	name: 'Name or part of a name, in any language of the game',
	text: 'Name or part of a name to look for, in any language of the game',
	by: 'What the name is',
	ways: {
		name: 'An entry of this list',
		material: 'A material, named itself',
		material_condition: 'Something that meets a condition for a material',
		liked: 'A favorite or liked gift, named itself',
		liked_condition: 'Something that meets the condition for a liked gift',
		disliked: 'A disliked gift, named itself',
		disliked_condition: 'Something that meets the condition for a disliked gift',
		reward: 'A reward, named itself',
		reward_condition: 'Something that meets the condition for a reward',
		goal: 'Something that an objective names',
		goal_condition: 'Something that meets the condition of an objective',
		merchant: 'A merchant',
		offer: 'Something that is offered',
		cost: 'Something that an offer costs',
		cost_condition: 'Something that meets the condition for a cost',
		recipient: 'A person that is named as a recipient'
	},
	/** Above what selling gives. */
	sameOffers: (n: number) => `${n} shops whose merchant is not confirmed have exactly these offers.`,
	salesNote: 'What an item gives when it is sold, as stated in the game files. What it costs to buy is a different number, and stands with the merchants.',
	salesOptions: 'Several options are different ways to sell. Different currencies are never added up.',
	soldFor: 'Items that give it when sold',
	goods: {
		note: 'Things that merchants in the game files offer or take, and things that give something when sold. Whether any of this is possible now is not confirmed.',
		choose: 'Buy, sell or exchange',
		every: 'Everything',
		/** A choice, and what it means. */
		deals: { buy: 'Buy', sell: 'Sell', exchange: 'Exchange', exchange_condition: 'Exchange, by a condition' },
		means: {
			buy: 'Merchants offer these. Below each one is what they ask for it.',
			sell: 'These give something when sold.',
			exchange: 'Merchants ask for these, named themselves, and give something else for them.',
			exchange_condition: 'Merchants ask for anything that meets a condition, and these are listed as meeting it. They give something else for them.'
		},
		/** Once for all entries. */
		buyOpen: 'Where an entry has no merchant, or no number of what one gets, it is not stated or not confirmed.',
		of: (n: number) => (n === 1 ? '1 offer' : `${n} offers`),
		first: (n: number, all: number) => `${n} of ${all} offers stand here. The page of the item has all of them.`
	},
	currency: {
		note: 'What merchants in the game files take as payment, the most common first. Each one leads to where it comes from, what it is for, and its merchants.',
		takenBy: (n: number) => `Merchants that take it: ${n}`,
		some: (n: number) => `At most ${n} entries of each kind stand here. The page of the item has all of them, and what they cost. Whether one can be used now is not confirmed.`,
		all: (kind: string, n: number) => `${kind}: all entries (${n})`,
		/** No entry says it, out of the first ones that were looked at. */
		open: (read: number, all: number) => (read < all ? `Which ones the first ${read} of them are is not confirmed.` : 'Which ones they are is not confirmed.'),
		errands: 'Errands that name it as a reward',
		pays: 'The merchants below have what it pays for.'
	},
	conditionNote: 'These entries ask for a condition, and what you looked for is listed as meeting it.',
	foreign: (n: number) => `Found by a name in another language: ${n}`,
	foreignFirst: (n: number) => `The first ${n} of them:`,
	kind: 'Add a condition',
	submit: 'Show',
	found: (n: number, all: number) => `${n} of ${all} found`,
	nothing: statesEn.nothingFound,
	/** The other groups have words elsewhere. */
	groups: {
		role: 'What is known about the person',
		deal: 'Buy, sell or exchange',
		quest_kind: 'Kind of quest',
		goal: 'Kind of objective',
		input: 'Text for this way to play',
		event_part: 'What its text says something about',
		emote_kind: 'Stated in the game files'
	},
	roles: { gifts: 'Preferences for gifts', levels: 'Friendship levels', quests: 'Gives quests', shop: 'Is a merchant' },
	back: (title: string) => `Back to the list: ${title}`,
	toList: (title: string) => `To the list: ${title}`,
	related: 'Related pages'
};

export const filterJa: typeof filterEn = {
	title: 'この一覧を絞り込む',
	name: '名称またはその一部(ゲームのどの言語でも可)',
	text: '探す名称またはその一部(ゲームのどの言語でも可)',
	by: '名称が指すもの',
	ways: {
		name: 'この一覧の項目',
		material: '材料(直接の指定)',
		material_condition: '材料の条件に合うもの',
		liked: '大好き・好きと指定されたギフト',
		liked_condition: '「好き」の条件に合うギフト',
		disliked: '苦手なギフト(直接の指定)',
		disliked_condition: '苦手なギフトの条件に合うもの',
		reward: '報酬(直接の指定)',
		reward_condition: '報酬の条件に合うもの',
		goal: '目標が指定しているもの',
		goal_condition: '目標の条件に合うもの',
		merchant: '商人',
		offer: '取り扱いのあるもの',
		cost: '支払いに使うもの(直接の指定)',
		cost_condition: '支払いの条件に合うもの',
		recipient: '受け取り手として指定されている人物'
	},
	sameOffers: (n) => `商人が未確認の店${n}件の取扱品は、すべて同じです。`,
	salesNote: 'ゲームデータにある、アイテムを売却したときに得られるものです。購入時の費用は別の数値で、商人の一覧にあります。',
	salesOptions: '複数の選択肢は、それぞれ別の売り方です。異なる通貨は合算していません。',
	soldFor: '売却するとこれを得られるアイテム',
	goods: {
		note: 'ゲームデータで、商人が扱うもの、商人への支払いに使うもの、売却すると何かを得られるものの一覧です。現在利用できるかどうかは未確認です。',
		choose: '購入・売却・交換',
		every: 'すべて',
		deals: { buy: '購入', sell: '売却', exchange: '交換', exchange_condition: '交換(条件に合うもの)' },
		means: {
			buy: '商人が扱うものです。それぞれの下に、必要なものを示しています。',
			sell: '売却すると何かを得られるものです。',
			exchange: '商人が直接指定して求めるもので、渡すと別のものを得られます。',
			exchange_condition: '商人が条件を指定して求めるもののうち、その条件に合うものとして掲載されているものです。渡すと別のものを得られます。'
		},
		buyOpen: '商人や得られる数を示していない項目は、その記載がないか、未確認です。',
		of: (n) => `${n}件`,
		first: (n, all) => `${all}件のうち${n}件を示しています。すべての項目は、アイテムのページにあります。`
	},
	currency: {
		note: 'ゲームデータで商人への支払いに使うものを、取り扱う商人の多い順に並べています。それぞれのページに、入手方法、用途、商人の一覧があります。',
		takenBy: (n) => `これで支払える商人: ${n}`,
		some: (n) => `ここには、種類ごとに${n}件までを示しています。すべての項目と、それに必要なものは、アイテムのページにあります。現在利用できるかどうかは未確認です。`,
		all: (kind, n) => `${kind}: すべての項目 (${n})`,
		open: (read, all) => (read < all ? `最初の${read}件がどれなのかは未確認です。` : 'どれなのかは未確認です。'),
		errands: 'これを報酬に指定しているお使い',
		pays: '支払って得られるものは、下の商人の一覧にあります。'
	},
	conditionNote: '条件を指定している項目です。探しているものは、その条件に合うものとして載っています。',
	foreign: (n) => `別の言語の名称で一致したもの: ${n}件`,
	foreignFirst: (n) => `このうち最初の${n}件:`,
	kind: '条件を追加',
	submit: '表示する',
	found: (n, all) => `${all}件中${n}件`,
	nothing: statesJa.nothingFound,
	/** The other groups have words elsewhere. */
	groups: {
		role: '人物についてわかっていること',
		deal: '購入・売却・交換',
		quest_kind: 'クエストの種類',
		goal: '目標の種類',
		input: '操作方法ごとの文面',
		event_part: '文章に記載のある内容',
		emote_kind: 'ゲームデータにある設定'
	},
	roles: { gifts: 'ギフトの好み', levels: '友情レベル', quests: 'クエストを依頼する', shop: '商人' },
	back: (title) => `一覧に戻る: ${title}`,
	toList: (title) => `一覧へ: ${title}`,
	related: '関連するページ'
};
