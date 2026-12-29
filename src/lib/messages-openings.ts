/** Interface texts about what is unlocked and what unlocks it. Our own words. */
export const openingsEn = {
	title: 'What unlocks what',
	/** Link to the list, from where somebody looks for it. */
	find: 'Find what unlocks something',
	note: 'Read from the game files. What is decided only online, while one plays, is not in them. The order is by name and is none of the game.',
	features: 'Features and stock',
	items: 'Items that a level or a quest unlocks',
	gated: 'Things and people that ask for a level',
	open: 'Something is closed, and what opens it is not in the game files',
	unnamed: (n: number) => `Something without a name in the game (number ${n} here)`,
	unnamedOne: 'Something without a name in the game',
	/** Behind an opening part. */
	allUnnamed: (n: number) => `${n} more without a name in the game`,
	unlockedBy: 'Unlocked by',
	needed: 'Needed for',
	opens: 'This opens',
	nothing: 'The game’s own summary lists nothing for it.',
	part: {
		shop_items: (n: number) => `${n} ${n === 1 ? 'thing' : 'things'} in shops`,
		recipes: (n: number) => `${n} ${n === 1 ? 'recipe' : 'recipes'}`,
		resource_trades: (n: number) => `${n} ${n === 1 ? 'trade' : 'trades'} of resources`,
		quests: (n: number) => `${n} ${n === 1 ? 'quest' : 'quests'}`,
		default: (n: number) => `${n} of a kind that is not stated`
	},
	partNote: 'The numbers are from the game’s own summary. Which things they are is only said where the game files say it.',
	made: 'made at',
	use: {
		send_direct_messages: 'Sending messages to the other player',
		follow_player: 'Following the other player',
		give_gifts_to_player: 'Giving gifts to the other player',
		see_friend_visuals: 'Seeing what is shown only between friends',
		teleport_to_player: 'Travelling to the other player at once',
		see_presence: 'Seeing whether the other player is there'
	},
	useNote: 'The game asks for this. Whether it asks for more while one plays online is not in the game files.',
	step: 'listed at stage',
	reward: 'as what its reward stands for',
	what: {
		use: 'Using it',
		give_gifts: 'Giving gifts',
		menu_option: 'An entry of its menu',
		relationship: 'The relationship with this person'
	},
	/** Heading on the page of a thing or a person. */
	openedBy: 'What has to be unlocked first',
	/** Heading on the page of a quest. */
	quest: 'What this quest may unlock',
	needs: 'needs'
};
export const openingsJa: typeof openingsEn = {
	title: '解放されるものと解放の方法',
	find: '解放されるものから、解放の方法を探す',
	note: 'ゲームデータから読み取った内容です。プレイ中にオンラインで決まることは含まれません。並びは名称順で、ゲーム内の順序ではありません。',
	features: '機能・品ぞろえ',
	items: 'レベルやクエストで解放されるアイテム',
	gated: 'レベルが必要なもの・人物',
	open: '解放が必要で、その方法がゲームデータにないもの',
	unnamed: (n) => `ゲーム内に名称がないもの(当サイトでの番号${n})`,
	unnamedOne: 'ゲーム内に名称がないもの',
	allUnnamed: (n) => `ほかに、ゲーム内に名称がないもの ${n}件`,
	unlockedBy: '解放の方法',
	needed: '必要になる場面',
	opens: '解放される内容',
	nothing: 'ゲーム内の要約には、内容の記載がありません。',
	part: {
		shop_items: (n) => `店の品 ${n}点`,
		recipes: (n) => `レシピ ${n}件`,
		resource_trades: (n) => `素材の交換 ${n}件`,
		quests: (n) => `クエスト ${n}件`,
		default: (n) => `種類の記載がないもの ${n}件`
	},
	partNote: '数はゲーム内の要約によるものです。どれを指すかは、ゲームデータに記載がある場合だけ示します。',
	made: '制作場所:',
	use: {
		send_direct_messages: '相手のプレイヤーへのメッセージ送信',
		follow_player: '相手のプレイヤーについて行くこと',
		give_gifts_to_player: '相手のプレイヤーへのギフト',
		see_friend_visuals: 'フレンド同士だけに見える表示',
		teleport_to_player: '相手のプレイヤーのもとへの瞬間移動',
		see_presence: '相手のプレイヤーがいるかどうかの確認'
	},
	useNote: 'ゲームはこの解放を求めます。プレイ中にオンラインでほかの条件も求めるかどうかは、ゲームデータにありません。',
	step: '記載されている段階:',
	reward: '報酬が表すものとして',
	what: {
		use: '使用',
		give_gifts: 'ギフト',
		menu_option: 'メニューの項目の1つ',
		relationship: 'この人物との関係'
	},
	openedBy: '先に解放が必要なこと',
	quest: 'このクエストで解放される可能性があるもの',
	needs: '必要なもの:'
};
