import type { SeenLimit } from './contracts/recorded.ts';
import type { ItemKind, Quantity } from './contracts/web.ts';
import { capital, statesEn, statesJa } from './messages-states.ts';

type Seen = Pick<SeenLimit, 'meaning' | 'value'>;

/** Interface texts of the page of an item. Every number says what it counts. */
export const itemEn = {
	parts: 'On this page',
	/** Above what the page has nothing about. */
	missing: 'What this page does not have',
	/** What an item is, in our own words. */
	kinds: {
		furniture: 'Furniture',
		clothes: 'Clothes and hair',
		dye: 'Dyes and patterns',
		building: 'Building parts',
		material: 'Materials',
		food: 'Food',
		tool: 'Tools',
		gift: 'Gifts and offerings',
		song: 'Songs',
		emote: 'Emotes',
		travel: 'Mounts and gliders',
		quest: 'For quests',
		other: 'Other'
	} satisfies Record<ItemKind, string>,
	/** The choices above the tiles. */
	bag: {
		search: 'Search by name',
		all: 'All',
		close: 'Close'
	},
	/** Ways that are not listed. */
	testWays: (n: number) => `Other ways that look like tests of the developers: ${n}. They are not listed, and whether they exist in the game is not confirmed.`,
	/** Of a sign with only the number. */
	limitTitle: 'Limit',
	/** The number of the game files. What it limits is a sentence of its own, because only a look into the game tells. */
	limit: (n: Quantity) => (n.state === 'given' ? `Limit for this item: ${n.value}` : 'A limit for this item is not confirmed.'),
	limitOpen: 'Whether this is the size of one stack or the most that a player can hold is not confirmed.',
	/** `days`: when it was reported, which is not when it was seen. */
	limitSeen: ({ meaning, value }: Seen, checked: boolean, days: string) =>
		`${checked ? capital(statesEn.checked) : 'Seen in the game'}: ${meaning === 'holding_limit' ? `a player can hold ${value} at most` : `one stack has ${value} at most`} (reported on ${days}).`,
	/** The program says it, and nobody saw it. */
	limitRead: {
		holding_limit: (n: number) => `A player can hold ${n} at most, in all bags together (${statesEn.program}).`,
		one_stack: (n: number) => `One stack has ${n} at most (${statesEn.program}).`
	},
	limitDiffers: {
		observed_value_differs: `${capital(statesEn.conflict)}: the number stated and the number seen in the game are not the same. Which one holds is not confirmed.`,
		observed_meaning_differs: `${capital(statesEn.conflict)}: what was seen in the game does not agree on what the number is. Whether it is the size of one stack or the most that a player can hold is not confirmed.`,
		client: `${capital(statesEn.conflict)}: what was seen in the game and what was ${statesEn.program} do not agree on what the number is. Whether it is the size of one stack or the most that a player can hold is not confirmed.`
	},
	limitPartly: 'This holds only in some cases. For the others it is not confirmed.',
	/** What one purchase, craft or reward gives. */
	gets: (amount: string) => `gives ${amount}`,
	/** What names the table of a reward, before its name. */
	holder: { quest_step: 'Quest', tournament: 'Tournament', shared_goal: 'Shared goal', bounty: 'Bounty', beacon_offering: 'Beacon offering', bundle: 'Bundle' },
	holderOpen: 'Each of these is in a list of rewards. Whether one always gets it from there is not confirmed.',
	/** Before a price. */
	forRecipe: 'Recipe',
	forRecipeOpen: 'A price marked “Recipe” buys the recipe that makes this item, not the item itself.',
	anyShop: 'A price without a merchant is the one common to all shops. Whether a shop sells it, and which one, is not confirmed.',
	shopOpen: 'shop not confirmed',
	standIn: 'There is also a price common to all shops. Whether a shop sells it is not confirmed, so it does not count as a way to get it.',
	shopNotFound: 'For a price without a merchant the shop was not found.',
	countedInClient: (n: number) => `Where no number is stated, the game counts ${n}. Whether one gets as many is not confirmed.`,
	/** What is needed of this item. */
	needs: { quest: (amount: string) => `asks for ${amount}`, craft: (amount: string) => `takes ${amount}`, buy: (amount: string) => `costs ${amount}` },
	/** Above entries that all have it. */
	allByCondition: 'All entries shown here are listed as meeting a condition.',
	/** Before their numbers. */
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
	missing: 'このページにない情報',
	kinds: {
		furniture: '家具',
		clothes: '衣装・髪型',
		dye: '染料・壁紙',
		building: '建築',
		material: '素材',
		food: '食べ物',
		tool: '道具',
		gift: 'ギフト・お供え',
		song: '曲',
		emote: 'エモート',
		travel: '乗り物・グライダー',
		quest: 'クエスト用',
		other: 'その他'
	},
	bag: {
		search: '名前でさがす',
		all: 'すべて',
		close: '閉じる'
	},
	testWays: (n) => `開発者のテスト用に見える入手方法が、ほかに${n}件あります。一覧には載せていません。ゲームに実在するかは未確認です。`,
	limitTitle: '上限',
	limit: (n) => (n.state === 'given' ? `このアイテムの上限: ${n.value}` : 'このアイテムの上限は未確認です。'),
	limitOpen: '1スタックの上限なのか、所持できる数の上限なのかは未確認です。',
	limitSeen: ({ meaning, value }, checked, days) =>
		`${checked ? statesJa.checked : 'ゲーム内で見た内容'}: ${meaning === 'holding_limit' ? '所持できる数の上限' : '1スタックの上限'}は${value}個(報告日: ${days})。`,
	limitRead: {
		holding_limit: (n) => `所持できる数の上限は、すべてのバッグを合わせて${n}個です(${statesJa.program})。`,
		one_stack: (n) => `1スタックの上限は${n}個です(${statesJa.program})。`
	},
	limitDiffers: {
		observed_value_differs: `${statesJa.conflict}: 記載されている数と、ゲーム内で見た数が異なります。どちらが正しいかは未確認です。`,
		observed_meaning_differs: `${statesJa.conflict}: 何の上限なのかについて、ゲーム内で見た内容が一致していません。1スタックの上限なのか、所持できる数の上限なのかは未確認です。`,
		client: `${statesJa.conflict}: 何の上限なのかについて、ゲーム内で見た内容と、ゲームの仕組みから読み取った内容が一致していません。1スタックの上限なのか、所持できる数の上限なのかは未確認です。`
	},
	limitPartly: '当てはまるのは一部の場合だけです。ほかの場合は未確認です。',
	gets: (amount) => `入手数 ${amount}`,
	holder: { quest_step: 'クエスト', tournament: '大会', shared_goal: '共同の目標', bounty: '協力の依頼', beacon_offering: 'ビーコンへの供物', bundle: 'セット' },
	holderOpen: 'いずれも報酬の一覧に含まれています。そこから必ず手に入るかどうかは未確認です。',
	forRecipe: 'レシピ',
	forRecipeOpen: '「レシピ」と付いた価格で買えるのは、このアイテムを作るレシピです。アイテムそのものの価格ではありません。',
	anyShop: '商人を示していない価格は、店に共通の価格です。売っている店があるか、どの店かは未確認です。',
	shopOpen: '店は未確認',
	standIn: '店に共通の価格もあります。売っている店があるかどうかは未確認なので、入手方法には数えていません。',
	shopNotFound: '商人を示していない価格には、店が見つかっていないものがあります。',
	countedInClient: (n) => `数の記載がない場合、ゲームは${n}個として数えます。実際に${n}個手に入るかどうかは未確認です。`,
	needs: { quest: (amount) => `必要数 ${amount}`, craft: (amount) => `使用数 ${amount}`, buy: (amount) => `支払う数 ${amount}` },
	allByCondition: 'ここに示す項目は、すべて条件に合うものとして掲載しています。',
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
