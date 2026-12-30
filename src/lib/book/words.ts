import type { BookKind, BookPlace, BookSection } from '../contracts/book.ts';
import type { Colour } from '../colours.ts';
import type { Locale } from '../contracts/locales.ts';

/** What the book itself says. The names of things, sets, styles, sizes and grades are those of the game. */
const ja = {
	title: 'アイテム図鑑', back: '戻る', search: '名前でさがす', find: 'さがす', filter: '絞り込み', test: 'テスト版・非公式', menu: '言語とこのサイトについて', close: '閉じる', found: 'さがした結果',
	kinds: { decor: '装飾', fashion: 'ファッション', finds: '収集品', tools: '道具', materials: '素材', currencies: '通貨', supplies: '消耗品', recipes: 'レシピ', dyes: '染料', emotes: 'エモートと称号', music: '音楽', gifts: 'ギフト', quests: 'クエスト' } satisfies Record<BookKind, string>,
	sections: { seats: 'イスとベッド', tables: 'テーブル', storage: '収納', lights: '照明', rugs: 'ラグ', floor: '床に置くもの', small: '小物', walls: '壁飾り', ceiling: '天井飾り', plants: '植物と自然', stations: '作業台', devices: '仕掛け', building: '建材', houses: '家と部屋' } satisfies Record<BookSection, string>,
	parts: {
		'small.food': '食べ物と飲み物', 'small.kitchen': '食器とキッチン', 'small.books': '本と文房具', 'small.electric': '家電と音響', 'small.figures': 'おもちゃと置物', 'small.green': '鉢植えと花', 'small.tools': '道具', 'small.boxes': '箱と積めるもの',
		'walls.pictures': '絵とポスター', 'walls.ornaments': '飾り', 'walls.mirrors': '鏡とフック', 'walls.signs': '看板', 'walls.fittings': '壁の設備', 'walls.tiles': '壁タイル',
		'building.floors': '床と土台', 'building.walls': '壁', 'building.posts': '柱', 'building.doors': 'ドア', 'building.windows': '窓', 'building.stairs': '階段', 'building.roofs': '屋根', 'building.fences': '柵と門'
	} as Record<string, string>,
	view: '表示', views: { pictures: '絵', ways: '入手方法', sets: 'セット' }, making: 'ムードボードを作る',
	all: 'すべて', owned: '持っているか', notYet: 'まだ', have: '持っている', style: '雰囲気', where: '置ける場所',
	places: { home: '自宅', waystation: 'ウェイステーション', wilderness: '荒野' } satisfies Record<BookPlace, string>, undecided: '未定',
	buy: '買う', craft: '作る', recipe: 'レシピ', learned: 'レシピ解放済み', noRecipe: 'レシピなし', isLearned: '解放済み',
	other: { quest: 'クエスト', reward: 'ごほうび', level: 'レベルアップ' }, unknownWay: 'まだわかっていません', way: '入手方法', others: 'ほかの値段もあります', any: 'など',
	set: 'セット', noSet: 'セットなし', material: '使う素材', size: '大きさ', grade: 'レア度', does: 'しかけ', doing: { light: '光る', sound: '音が出る', water: '水が出る', fire: '火がつく' },
	cells: 'マス', more: 'もっとくわしく', see: '{n}件を見る', none: '見つかりませんでした', clear: '条件をはずす',
	board: 'ムードボード', newBoard: '新しいボード', whereTo: 'どこを飾りますか？', boardName: 'ボード{n}', nameOf: 'ボードの名前', here: 'ここに貼る', choose: '選ぶ', counted: '{n}点中 {m}点もっている', put: '貼る', takeOff: 'はがす', remove: 'このボードを消す', sure: '消しますか？', yes: '消す', no: 'やめる', fold: 'ボードをたたむ', unfold: 'ボードを開く', empty: '＋で貼ってみましょう',
	missing: '足りないもの', toBuy: '買うと（{n}点）', toCraft: '作ると（{n}点）', without: 'ほかの方法で手に入れるもの {n}点',
	dyeing: '染める', dyeWays: { finished: '完成品', dyes: '染料' }, backToList: '‹ 一覧', original: '元の色', colourCount: '{n}色', haveDye: 'この染料を持っている', dyesHad: '持っている染料', noPattern: '模様なし', dyeNow: 'いまの色：', colourOnBoard: 'ボードに貼った品の色を選んでいます。', dyesUsed: '使う染料', noGrade: 'レア度なし', pinned: '{n}点貼った',
	colours: { red: '赤', orange: 'オレンジ', yellow: '黄', green: '緑', teal: '青緑', blue: '青', purple: '紫', pink: 'ピンク', brown: '茶', white: '白', grey: '灰', black: '黒' } satisfies Record<Colour, string> as Record<Colour, string>,
	forms: '色と形', failed: 'この端末に記録できませんでした。', noScript: 'この画面を使うには、JavaScriptを有効にしてください。'
};
export type BookWords = typeof ja;
const en: BookWords = {
	title: 'Item book', back: 'Back', search: 'Search by name', find: 'Search', filter: 'Filter', test: 'Unofficial test version', menu: 'Language and about this site', close: 'Close', found: 'Results',
	kinds: { decor: 'Decorations', fashion: 'Fashion', finds: 'Collectibles', tools: 'Tools', materials: 'Materials', currencies: 'Currencies', supplies: 'Supplies', recipes: 'Recipes', dyes: 'Dyes', emotes: 'Emotes and titles', music: 'Music', gifts: 'Gifts', quests: 'Quests' },
	sections: { seats: 'Chairs and beds', tables: 'Tables', storage: 'Storage', lights: 'Lights', rugs: 'Rugs', floor: 'On the floor', small: 'Small things', walls: 'Wall decor', ceiling: 'Ceiling decor', plants: 'Plants and nature', stations: 'Crafting stations', devices: 'Devices', building: 'Building parts', houses: 'Houses and rooms' },
	parts: {
		'small.food': 'Food and drink', 'small.kitchen': 'Tableware and kitchen', 'small.books': 'Books and stationery', 'small.electric': 'Electronics and sound', 'small.figures': 'Toys and figures', 'small.green': 'Potted plants and flowers', 'small.tools': 'Tools', 'small.boxes': 'Boxes and stacks',
		'walls.pictures': 'Pictures and posters', 'walls.ornaments': 'Ornaments', 'walls.mirrors': 'Mirrors and hooks', 'walls.signs': 'Signs', 'walls.fittings': 'Fittings', 'walls.tiles': 'Wall tiles',
		'building.floors': 'Floors and bases', 'building.walls': 'Walls', 'building.posts': 'Posts', 'building.doors': 'Doors', 'building.windows': 'Windows', 'building.stairs': 'Stairs', 'building.roofs': 'Roofs', 'building.fences': 'Fences and gates'
	},
	view: 'View', views: { pictures: 'Pictures', ways: 'How to get', sets: 'Sets' }, making: 'Make a mood board',
	all: 'All', owned: 'Owned', notYet: 'Not yet', have: 'Owned', style: 'Style', where: 'Can be placed',
	places: { home: 'Home', waystation: 'Waystation', wilderness: 'Wilderness' }, undecided: 'Not sure yet',
	buy: 'Buy', craft: 'Craft', recipe: 'Recipe', learned: 'Recipe unlocked', noRecipe: 'No recipe', isLearned: 'Unlocked',
	other: { quest: 'Quest', reward: 'Reward', level: 'Level up' }, unknownWay: 'Not known yet', way: 'How to get', others: 'There are other prices too', any: 'or similar',
	set: 'Set', noSet: 'No set', material: 'Material', size: 'Size', grade: 'Rarity', does: 'Effects', doing: { light: 'Lights up', sound: 'Makes sound', water: 'Gives water', fire: 'Burns' },
	cells: 'cells', more: 'More details', see: 'Show {n}', none: 'Nothing was found', clear: 'Clear filters',
	board: 'Mood boards', newBoard: 'New board', whereTo: 'Where will you decorate?', boardName: 'Board {n}', nameOf: 'Name of the board', here: 'Pinning here', choose: 'Choose', counted: '{m} of {n} owned', put: 'Pin', takeOff: 'Unpin', remove: 'Delete this board', sure: 'Delete it?', yes: 'Delete', no: 'Keep', fold: 'Fold the boards', unfold: 'Open the boards', empty: 'Pin something with +',
	missing: 'Still missing', toBuy: 'To buy ({n})', toCraft: 'To craft ({n})', without: '{n} to get another way',
	dyeing: 'Dye', dyeWays: { finished: 'Finished', dyes: 'Dyes' }, backToList: '‹ List', original: 'Original colour', colourCount: '{n} colours', haveDye: 'I have this dye', dyesHad: 'Dyes I have', noPattern: 'No pattern', dyeNow: 'Colour now: ', colourOnBoard: 'You are choosing the colour of something on your board.', dyesUsed: 'Dyes used', noGrade: 'No rarity', pinned: '{n} pinned',
	colours: { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink', brown: 'Brown', white: 'White', grey: 'Grey', black: 'Black' },
	forms: 'Colours and forms', failed: 'This could not be saved on your device.', noScript: 'Please turn on JavaScript to use this screen.'
};
/** Other languages are not written yet: they get English, and the page says so in its `lang`. */
export const bookWords = (locale: Locale): { words: BookWords; lang: 'ja' | 'en' } => (locale === 'ja' ? { words: ja, lang: 'ja' } : { words: en, lang: 'en' });
