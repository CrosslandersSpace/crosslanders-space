import type { Quantity } from './contracts/web.ts';

/** Interface texts of the page of an item. Every number says what it counts. */
export const itemEn = {
	parts: 'On this page',
	stack: (n: Quantity) => (n.state === 'given' ? `One stack holds up to ${n.value}.` : 'How many one stack holds is not confirmed.'),
	stackNote: 'This is not a limit on how many a player can own in all. No such limit is confirmed.',
	/** What one purchase, craft or reward gives. */
	gets: (amount: string) => `gives ${amount}`,
	/** What is needed of this item. */
	needs: { quest: (amount: string) => `asks for ${amount}`, craft: (amount: string) => `takes ${amount}`, buy: (amount: string) => `costs ${amount}` },
	/** Above entries that all have it. */
	allByCondition: 'All entries shown here are listed as meeting a condition.',
	/** Before their numbers. */
	sameNamed: (n: number) => `${n} with this name, by their number on this site`,
	forPieces: (amount: string) => `for ${amount} of it`,
	merchant: 'Merchant',
	/** A link behind what is made. */
	recipe: 'Recipe',
	building: 'as material for the building',
	/** Above what is made with it. */
	makes: (recipes: number, buildings: number) =>
		`${[...(recipes > 0 ? [`Recipes on this site: ${recipes}`] : []), ...(buildings > 0 ? [`buildings: ${buildings}`] : [])].join(', ')}, counted over all pages of this list. For an entry without a link to a recipe, this site has none.`,
	sharedCondition: 'Where an entry is listed as meeting a condition and leads to a recipe or is a building, that takes anything that meets this condition',
	ownCondition: 'Where a condition follows, the recipe or the building takes anything that meets it. This item is listed as one that does.',
	/** Links to lists that are narrowed to the name of this item. */
	find: {
		offer: 'Compare the merchants that offer it',
		cost: 'All merchants that take it',
		cost_condition: 'All merchants where it meets the condition for a cost',
		material: 'All recipes that name it as a material',
		material_condition: 'All recipes where it meets the condition for a material',
		liked: 'All people who like it, named itself',
		disliked: 'All people who dislike it, named itself',
		liked_condition: 'All people where it meets the condition for a liked gift',
		disliked_condition: 'All people where it meets the condition for a disliked gift'
	}
};

export const itemJa: typeof itemEn = {
	parts: 'このページの内容',
	stack: (n) => (n.state === 'given' ? `1スタックの上限は${n.value}個です。` : '1スタックの上限は未確認です。'),
	stackNote: '所持できる総数の上限ではありません。総数の上限は未確認です。',
	gets: (amount) => `入手数 ${amount}`,
	needs: { quest: (amount) => `必要数 ${amount}`, craft: (amount) => `使用数 ${amount}`, buy: (amount) => `支払う数 ${amount}` },
	allByCondition: 'ここに示す項目は、すべて条件に合うものとして掲載しています。',
	sameNamed: (n) => `同じ名称のもの${n}件(このサイトでの番号)`,
	forPieces: (amount) => `受け取る数 ${amount}`,
	merchant: '商人',
	recipe: 'レシピ',
	building: '建築物の材料',
	makes: (recipes, buildings) =>
		`${[...(recipes > 0 ? [`このサイトのレシピ: ${recipes}件`] : []), ...(buildings > 0 ? [`建築物: ${buildings}件`] : [])].join('、')}(この一覧の全ページの合計)。レシピへのリンクがない項目は、このサイトにレシピがありません。`,
	sharedCondition: '条件に合うものとして掲載している項目のうち、レシピへのリンクがあるものと建築物は、次の条件に合うものを材料にします',
	ownCondition: '条件が付いているレシピや建築物は、条件に合うものを材料にします。このアイテムは条件に合うものとして掲載されています。',
	find: {
		offer: 'これを取り扱う商人を比べる',
		cost: 'これで支払える商人をすべて見る',
		cost_condition: '支払いの条件にこれが合う商人をすべて見る',
		material: 'これを材料に指定しているレシピをすべて見る',
		material_condition: '材料の条件にこれが合うレシピをすべて見る',
		liked: 'これを好む人物をすべて見る(直接の指定)',
		disliked: 'これを苦手とする人物をすべて見る(直接の指定)',
		liked_condition: '「好き」の条件にこれが合う人物をすべて見る',
		disliked_condition: '苦手なギフトの条件にこれが合う人物をすべて見る'
	}
};
