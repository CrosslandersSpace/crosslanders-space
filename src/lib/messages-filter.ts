/** Interface texts about narrowing the lists of the guide pages and the ways between them. */
export const filterEn = {
	title: 'Narrow this list',
	name: 'Name or part of a name, in any language of the game',
	text: 'Name or part of a name to look for, in any language of the game',
	by: 'What the name is',
	ways: {
		name: 'An entry of this list',
		material: 'A material that the recipe names',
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
		recipient: 'A person that is named as a recipient',
		entry: 'Something to hand in, named itself',
		entry_condition: 'Something that meets the condition for what is handed in'
	},
	/** Above what selling gives. */
	salesNote: 'What an item gives when it is sold, as stated in the game files. What it costs to buy is a different number, and stands with the merchants.',
	salesOptions: 'Several options are different ways to sell. Different currencies are never added up.',
	soldFor: 'Items that give it when sold',
	conditionNote: 'These are possibilities: the entry asks for a condition, and what you looked for is listed as meeting it.',
	kind: 'Add a condition',
	submit: 'Show',
	found: (n: number, all: number) => `${n} of ${all} found`,
	nothing: 'No published information matches these conditions. This does not mean that there is no such thing in the game.',
	/** The other groups have words elsewhere. */
	groups: {
		role: 'What is known about the person',
		quest_kind: 'Kind of quest',
		goal: 'Kind of objective',
		input: 'Text for this way to play'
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
		material: 'レシピが指定している材料',
		material_condition: '材料の条件に合うもの',
		liked: '大好き・好きな贈り物(直接の指定)',
		liked_condition: '好きな贈り物の条件に合うもの',
		disliked: '苦手な贈り物(直接の指定)',
		disliked_condition: '苦手な贈り物の条件に合うもの',
		reward: '報酬(直接の指定)',
		reward_condition: '報酬の条件に合うもの',
		goal: '目標が指定しているもの',
		goal_condition: '目標の条件に合うもの',
		merchant: '商人',
		offer: '取り扱いのあるもの',
		cost: '支払いに使うもの(直接の指定)',
		cost_condition: '支払いの条件に合うもの',
		recipient: '受け取り手として指定されている人物',
		entry: '提出するもの(直接の指定)',
		entry_condition: '提出するものの条件に合うもの'
	},
	salesNote: 'ゲームデータにある、アイテムを売却したときに得られるものです。購入時の費用は別の数値で、商人の一覧にあります。',
	salesOptions: '複数の選択肢は、それぞれ別の売り方です。異なる通貨は合算していません。',
	soldFor: '売却するとこれを得られるアイテム',
	conditionNote: '候補の一覧です。各項目は条件を指定しており、探しているものはその条件に合うものとして載っています。',
	kind: '条件を追加',
	submit: '表示する',
	found: (n, all) => `${all}件中${n}件`,
	nothing: '条件に一致する公開情報はありません。ゲーム内に存在しないという意味ではありません。',
	/** The other groups have words elsewhere. */
	groups: {
		role: '人物についてわかっていること',
		quest_kind: 'クエストの種類',
		goal: '目標の種類',
		input: '操作方法ごとの文面'
	},
	roles: { gifts: '贈り物の好み', levels: '友情レベル', quests: 'クエストを依頼する', shop: '商人' },
	back: (title) => `一覧に戻る: ${title}`,
	toList: (title) => `一覧へ: ${title}`,
	related: '関連するページ'
};
