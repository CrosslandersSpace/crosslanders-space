import type { BookKind, BookPlace, BookSection } from '../contracts/book.ts';
import type { Colour } from '../colours.ts';
import type { Locale } from '../contracts/locales.ts';

/** What the book itself says. The names of things, sets, styles, sizes and grades are those of the game. */
const ja = {
	title: 'アイテム図鑑', back: '戻る', search: '名前でさがす', find: 'さがす', filter: '絞り込み', test: 'テスト版・非公式', menu: '言語とこのサイトについて', close: '閉じる', found: 'さがした結果',
	kinds: { decor: '装飾', fashion: 'ファッション', finds: '収集品', tools: '道具', materials: '素材', currencies: '通貨', supplies: '消耗品', recipes: 'レシピ', dyes: '染料', emotes: 'エモートと称号', music: '音楽', gifts: 'ギフト', quests: 'クエスト' } satisfies Record<BookKind, string>,
	sections: { seats: 'イスとベッド', tables: 'テーブル', storage: '収納', lights: '照明', rugs: 'ラグ', floor: '床に置くもの', small: '小物', walls: '壁飾り', ceiling: '天井飾り', plants: '植物と自然', stations: '作業台', devices: '仕掛け', building: '建材', houses: '家と部屋', hair: '髪とヒゲ', hats: '帽子とかぶりもの', face: 'メガネとマスク', tops: 'トップス', dresses: 'ワンピースとつなぎ', bottoms: 'ボトムス', shoes: '靴', backpacks: 'リュック', gliders: 'グライダー' } satisfies Record<BookSection, string>,
	parts: {
		'floor.statues': '像と大きな飾り', 'floor.green': '植物', 'floor.signs': '看板・掲示板', 'floor.screens': 'ついたてと台', 'floor.bath': '水まわり', 'floor.heat': '調理と暖房', 'floor.camp': 'テントと焚き火', 'floor.games': '遊びと音', 'floor.others': 'そのほか',
		'small.food': '食べ物と飲み物', 'small.kitchen': '食器とキッチン', 'small.books': '本と文房具', 'small.electric': '家電と音響', 'small.figures': 'おもちゃと置物', 'small.green': '鉢植えと花', 'small.tools': '道具', 'small.boxes': '箱と積めるもの',
		'walls.pictures': '絵とポスター', 'walls.ornaments': '飾り', 'walls.mirrors': '鏡とフック', 'walls.signs': '看板', 'walls.fittings': '壁の設備', 'walls.tiles': '壁タイル',
		'building.floors': '床と土台', 'building.walls': '壁', 'building.posts': '柱', 'building.doors': 'ドア', 'building.windows': '窓', 'building.stairs': '階段', 'building.roofs': '屋根', 'building.fences': '柵と門',
		'hair.hair': '髪', 'hair.beard': 'ヒゲ', 'hats.caps': '帽子', 'hats.ears': '耳・ツノ・髪飾り', 'hats.covers': '頭をおおうもの', 'face.glasses': 'メガネとゴーグル', 'face.masks': 'マスク', 'face.others': '補聴器・そのほか',
		'tops.shirts': 'シャツ', 'tops.sweaters': 'セーター', 'tops.jackets': '上着', 'tops.vests': 'ベストと鎧', 'tops.aprons': 'エプロン', 'tops.swim': '水着とタオル', 'dresses.dresses': 'ワンピース', 'dresses.suits': 'つなぎと着ぐるみ',
		'bottoms.pants': 'パンツ', 'bottoms.shorts': 'ショートパンツ', 'bottoms.skirts': 'スカート', 'bottoms.swim': '水着', 'shoes.sneakers': 'スニーカー', 'shoes.boots': 'ブーツ', 'shoes.leather': '革靴・そのほか', 'shoes.sandals': 'サンダルとスリッパ', 'shoes.feet': '足もと',
		'boosts.axe': '斧', 'boosts.pickaxe': 'つるはし', 'boosts.shovel': 'シャベル', 'boosts.machete': 'なた', 'boosts.shears': 'ハサミ', 'boosts.fishingRod': '釣り竿', 'rooms.wallpaper': '壁紙', 'rooms.flooring': '床', 'covers.roofs': '屋根', 'covers.ceilings': '天井'
	} as Record<string, string>,
	groups: {
		'materials.raw': '基本の素材', 'materials.fruits': '果物', 'materials.greens': '葉もの', 'materials.vegetables': '野菜', 'materials.nuts': '木の実', 'materials.pigments': '顔料', 'materials.moon': '月と胞子の素材', 'materials.gems': '宝石',
		'supplies.boosts': '道具の強化', 'supplies.garden': '肥料と薬', 'supplies.seeds': '種', 'supplies.throw': '遊び道具とおやつ', 'supplies.charms': 'チャームと券', 'supplies.open': '開けるもの',
		'dyes.clothes': '服', 'dyes.patterns': '模様', 'dyes.hairs': '髪', 'dyes.sails': 'グライダー', 'dyes.things': '装飾', 'dyes.rooms': '壁紙と床', 'dyes.covers': '天井と屋根', 'dyes.outside': '外壁',
		'emotes.alone': 'ひとりで', 'emotes.dance': 'ダンス', 'emotes.together': 'だれかと一緒に', 'emotes.titles': '称号', 'music.instruments': '楽器', 'music.songs': '曲',
		'gifts.friends': '友達や住人への贈り物', 'gifts.offerings': 'お供え', 'gifts.spirits': '精霊の飲食物と薬', 'gifts.special': '特別な贈り物', 'quests.residents': '住人', 'quests.spirits': '精霊', 'quests.events': 'お祭り', 'quests.others': 'そのほか'
	} as Record<string, string>,
	view: '表示', views: { pictures: '絵', ways: '入手方法', sets: 'セット' }, making: 'ムードボードを作る', fitting: '試着する', outfits: 'コーデ', outfitName: 'コーデ{n}', newOutfit: '新しいコーデ', nameOfOutfit: 'コーデの名前', foldOutfits: '試着をたたむ', unfoldOutfits: '試着を開く', removeOutfit: 'このコーデを消す',
	wear: '着る', wearSo: 'この色で着る', takeOffIt: '外す', tookOff: '外したもの：', nothingWorn: '＋で着せてみましょう', noModel: '人物には表示できません', has: 'もつ', undo: 'ひとつ戻す', pose: 'ポーズ', skin: '肌', dark: '暗い所', usual: 'もとの色', tone: '肌の色{n}', everywhere: '全身に使う', placeItem: '全体の色', placeAccent: '差し色', placePart: '部分{n}',
	missingN: '足りないもの {n}点', saved: '保存済み', share: '共有リンク', copied: 'リンクをコピーしました', shared: '届いたコーデ', keepIt: '自分のコーデに入れる', badLook: 'このリンクのコーデは読めませんでした。',
	all: 'すべて', owned: '持っているか', notYet: 'まだ', have: '持っている', style: '雰囲気', where: '置ける場所',
	places: { home: '自宅', waystation: 'ウェイステーション', wilderness: '荒野' } satisfies Record<BookPlace, string>, undecided: '未定',
	buy: '買う', craft: '作る', recipe: 'レシピ', learned: 'レシピ解放済み', noRecipe: 'レシピなし', isLearned: '解放済み',
	other: { quest: 'クエスト', reward: 'ごほうび', level: 'レベルアップ', shop: '買う', make: '作る' }, unknownWay: 'まだわかっていません', way: '入手方法', others: 'ほかの値段もあります', any: 'など',
	shops: '確認できた店', benches: '作れる作業台', atLevel: 'レベルの報酬', machine: '自動販売機', bench: '作業台', turns: '並ばない日もある', opens: { friend: '友達レベル{n}から', with: '{who}と友達レベル{n}から', home: '自宅ランク{n}から', club: 'コージークラブの枠', other: '条件あり' }, levelOf: { who: '{who}の友達レベル{n}', of: '{who} レベル{n}', home: '自宅ランク{n}', gets: 'もらえる', opened: '解放' },
	set: 'セット', noSet: 'セットなし', material: '使う素材と通貨', uses: '使い道', inQuests: 'クエストで使う {n}', unknownUse: 'まだわかっていません', hue: '色', shownOn: '見本', forQuest: 'クエスト', leftOver: 'あと{n}', size: '大きさ', grade: 'レア度', does: '特徴', doing: { light: '光る', sit: '座れる', stack: '積める', electric: '家電', machine: '機械', toy: 'おもちゃ', bear: 'クマ' }, tag: 'タグ', limit: '季節・祭典限定', limits: { winter: '冬季限定', spring: '春季限定', summer: '夏季限定', autumn: '秋季限定' }, limitedTo: '祭典限定: ', alwaysThere: '限定なし', sameTag: '同じものを一覧で見る',
	cells: 'マス', more: '見る', widen: '詳細', narrow: 'クイックビュー', titles: { basic: '基本情報', get: '入手方法', use: '使い道', leave: '売る・リサイクル・修理', near: '関連するもの' }, materials: '材料', madeApart: 'それぞれの違いは、まだわかっていません', price: '値段', madeOfIt: 'これで作るもの', boughtWithIt: 'これで買うもの', before: '前の品', after: '次の品', see: '{n}件を見る', none: '見つかりませんでした', clear: '条件をはずす',
	board: 'ムードボード', newBoard: '新しいボード', whereTo: 'どこを飾りますか？', boardName: 'ボード{n}', nameOf: 'ボードの名前', here: 'ここに貼る', choose: '選ぶ', counted: '{n}点中 {m}点もっている', put: '貼る', takeOff: 'はがす', remove: 'このボードを消す', sure: '消しますか？', yes: '消す', no: 'やめる', fold: 'ボードをたたむ', unfold: 'ボードを開く', empty: '＋で貼ってみましょう',
	missing: '足りないもの', toBuy: '買うと（{n}点）', toCraft: '作ると（{n}点）', without: 'ほかの方法で手に入れるもの {n}点',
	dyeing: '染める', dyeWays: { finished: '完成品', dyes: '染料' }, backToList: '‹ 一覧', original: '元の色', colourCount: '{n}色', haveDye: 'この染料を持っている', dyesHad: '持っている染料', noPattern: '模様なし', dyeNow: 'いまの色：', colourOnBoard: 'ボードに貼った品の色を選んでいます。', dyesUsed: '使う染料', noGrade: 'レア度なし', pinned: '{n}点貼った',
	colours: { red: '赤', orange: 'オレンジ', yellow: '黄', green: '緑', teal: '青緑', blue: '青', purple: '紫', pink: 'ピンク', brown: '茶', white: '白', grey: '灰', black: '黒' } satisfies Record<Colour, string> as Record<Colour, string>,
	given: '登録した', allOfIt: 'まとめて', wholeSet: 'そろった', setGives: 'そろえるともらえるもの', season: '季節', lunker: '大物', noStar: '星なし', noPicture: '画像なし',
	forms: '色と形', failed: 'この端末に記録できませんでした。', noScript: 'この画面を使うには、JavaScriptを有効にしてください。'
};
export type BookWords = typeof ja;
const en: BookWords = {
	title: 'Item book', back: 'Back', search: 'Search by name', find: 'Search', filter: 'Filter', test: 'Unofficial test version', menu: 'Language and about this site', close: 'Close', found: 'Results',
	kinds: { decor: 'Decorations', fashion: 'Fashion', finds: 'Collectibles', tools: 'Tools', materials: 'Materials', currencies: 'Currencies', supplies: 'Supplies', recipes: 'Recipes', dyes: 'Dyes', emotes: 'Emotes and titles', music: 'Music', gifts: 'Gifts', quests: 'Quests' },
	sections: { seats: 'Chairs and beds', tables: 'Tables', storage: 'Storage', lights: 'Lights', rugs: 'Rugs', floor: 'On the floor', small: 'Small things', walls: 'Wall decor', ceiling: 'Ceiling decor', plants: 'Plants and nature', stations: 'Crafting stations', devices: 'Devices', building: 'Building parts', houses: 'Houses and rooms', hair: 'Hair and beards', hats: 'Hats and headwear', face: 'Glasses and masks', tops: 'Tops', dresses: 'Dresses and suits', bottoms: 'Bottoms', shoes: 'Shoes', backpacks: 'Backpacks', gliders: 'Gliders' },
	parts: {
		'floor.statues': 'Statues and large pieces', 'floor.green': 'Greenery', 'floor.signs': 'Signs and boards', 'floor.screens': 'Screens and platforms', 'floor.bath': 'Bath and water', 'floor.heat': 'Cooking and heating', 'floor.camp': 'Tents and fires', 'floor.games': 'Games and sound', 'floor.others': 'Others',
		'small.food': 'Food and drink', 'small.kitchen': 'Tableware and kitchen', 'small.books': 'Books and stationery', 'small.electric': 'Electronics and sound', 'small.figures': 'Toys and figures', 'small.green': 'Potted plants and flowers', 'small.tools': 'Tools', 'small.boxes': 'Boxes and stacks',
		'walls.pictures': 'Pictures and posters', 'walls.ornaments': 'Ornaments', 'walls.mirrors': 'Mirrors and hooks', 'walls.signs': 'Signs', 'walls.fittings': 'Fittings', 'walls.tiles': 'Wall tiles',
		'building.floors': 'Floors and bases', 'building.walls': 'Walls', 'building.posts': 'Posts', 'building.doors': 'Doors', 'building.windows': 'Windows', 'building.stairs': 'Stairs', 'building.roofs': 'Roofs', 'building.fences': 'Fences and gates',
		'hair.hair': 'Hair', 'hair.beard': 'Beards', 'hats.caps': 'Hats', 'hats.ears': 'Ears, horns and hair ornaments', 'hats.covers': 'Hoods and helmets', 'face.glasses': 'Glasses and goggles', 'face.masks': 'Masks', 'face.others': 'Hearing aids and others',
		'tops.shirts': 'Shirts', 'tops.sweaters': 'Sweaters', 'tops.jackets': 'Jackets', 'tops.vests': 'Vests and armour', 'tops.aprons': 'Aprons', 'tops.swim': 'Swimwear and towels', 'dresses.dresses': 'Dresses', 'dresses.suits': 'Overalls and costumes',
		'bottoms.pants': 'Trousers', 'bottoms.shorts': 'Shorts', 'bottoms.skirts': 'Skirts', 'bottoms.swim': 'Swimwear', 'shoes.sneakers': 'Sneakers', 'shoes.boots': 'Boots', 'shoes.leather': 'Leather shoes and others', 'shoes.sandals': 'Sandals and slippers', 'shoes.feet': 'Feet',
		'boosts.axe': 'Axe', 'boosts.pickaxe': 'Pickaxe', 'boosts.shovel': 'Shovel', 'boosts.machete': 'Machete', 'boosts.shears': 'Shears', 'boosts.fishingRod': 'Fishing rod', 'rooms.wallpaper': 'Wallpaper', 'rooms.flooring': 'Floors', 'covers.roofs': 'Roofs', 'covers.ceilings': 'Ceilings'
	},
	groups: {
		'materials.raw': 'Basic materials', 'materials.fruits': 'Fruit', 'materials.greens': 'Greens', 'materials.vegetables': 'Vegetables', 'materials.nuts': 'Nuts', 'materials.pigments': 'Pigments', 'materials.moon': 'Moon and spores', 'materials.gems': 'Gems',
		'supplies.boosts': 'Tool enhancements', 'supplies.garden': 'Fertiliser and remedies', 'supplies.seeds': 'Seeds', 'supplies.throw': 'Toys and treats', 'supplies.charms': 'Charms and tickets', 'supplies.open': 'Things to open',
		'dyes.clothes': 'Clothes', 'dyes.patterns': 'Patterns', 'dyes.hairs': 'Hair', 'dyes.sails': 'Gliders', 'dyes.things': 'Decorations', 'dyes.rooms': 'Wallpaper and floors', 'dyes.covers': 'Ceilings and roofs', 'dyes.outside': 'Outer walls',
		'emotes.alone': 'Alone', 'emotes.dance': 'Dances', 'emotes.together': 'With somebody', 'emotes.titles': 'Titles', 'music.instruments': 'Instruments', 'music.songs': 'Songs',
		'gifts.friends': 'For friends and residents', 'gifts.offerings': 'Offerings', 'gifts.spirits': 'Food, drink and medicine for spirits', 'gifts.special': 'Special gifts', 'quests.residents': 'Residents', 'quests.spirits': 'Spirits', 'quests.events': 'Festivals', 'quests.others': 'Others'
	},
	view: 'View', views: { pictures: 'Pictures', ways: 'How to get', sets: 'Sets' }, making: 'Make a mood board', fitting: 'Try on', outfits: 'Outfits', outfitName: 'Outfit {n}', newOutfit: 'New outfit', nameOfOutfit: 'Name of the outfit', foldOutfits: 'Fold the fitting room', unfoldOutfits: 'Open the fitting room', removeOutfit: 'Delete this outfit',
	wear: 'Put on', wearSo: 'Wear in this colour', takeOffIt: 'Take off', tookOff: 'Taken off: ', nothingWorn: 'Put something on with +', noModel: 'Cannot be shown on the figure', has: 'Have', undo: 'One step back', pose: 'Pose', skin: 'Skin', dark: 'Dark room', usual: 'Usual colour', tone: 'Skin tone {n}', everywhere: 'Use on everything', placeItem: 'Main colour', placeAccent: 'Accent', placePart: 'Part {n}',
	missingN: 'Still missing: {n}', saved: 'Saved', share: 'Share link', copied: 'The link was copied', shared: 'Shared outfit', keepIt: 'Add to my outfits', badLook: 'The outfit in this link could not be read.',
	all: 'All', owned: 'Owned', notYet: 'Not yet', have: 'Owned', style: 'Style', where: 'Can be placed',
	places: { home: 'Home', waystation: 'Waystation', wilderness: 'Wilderness' }, undecided: 'Not sure yet',
	buy: 'Buy', craft: 'Craft', recipe: 'Recipe', learned: 'Recipe unlocked', noRecipe: 'No recipe', isLearned: 'Unlocked',
	other: { quest: 'Quest', reward: 'Reward', level: 'Level up', shop: 'Buy', make: 'Craft' }, unknownWay: 'Not known yet', way: 'How to get', others: 'There are other prices too', any: 'or similar',
	shops: 'Seen in these shops', benches: 'Made at', atLevel: 'Level rewards', machine: 'Vending machine', bench: 'Crafting station', turns: 'not there every day', opens: { friend: 'from friendship level {n}', with: 'from friendship level {n} with {who}', home: 'from home rank {n}', club: 'Cozy Club slot', other: 'has a condition' }, levelOf: { who: 'Friendship level {n} with {who}', of: '{who}, level {n}', home: 'Home rank {n}', gets: 'you get it', opened: 'unlocked' },
	set: 'Set', noSet: 'No set', material: 'Materials and currencies', uses: 'Used for', inQuests: 'Needed in {n} quests', unknownUse: 'Not known yet', hue: 'Colour', shownOn: 'Shown on', forQuest: 'Quest', leftOver: '{n} to go', size: 'Size', grade: 'Rarity', does: 'Features', doing: { light: 'Lights up', sit: 'To sit on', stack: 'Can be stacked', electric: 'Appliance', machine: 'Mechanical', toy: 'Toy', bear: 'Bears' }, tag: 'Tags', limit: 'Season or festival only', limits: { winter: 'Winter only', spring: 'Spring only', summer: 'Summer only', autumn: 'Autumn only' }, limitedTo: 'Festival only: ', alwaysThere: 'Not limited', sameTag: 'Show all with this in the list',
	cells: 'cells', more: 'Show', widen: 'Details', narrow: 'Quick view', titles: { basic: 'About it', get: 'How to get it', use: 'What it is for', leave: 'Selling, recycling, repairs', near: 'Goes with it' }, materials: 'Materials', madeApart: 'What sets these apart is not known yet', price: 'Price', madeOfIt: 'Made with it', boughtWithIt: 'Bought with it', before: 'The one before', after: 'The next one', see: 'Show {n}', none: 'Nothing was found', clear: 'Clear filters',
	board: 'Mood boards', newBoard: 'New board', whereTo: 'Where will you decorate?', boardName: 'Board {n}', nameOf: 'Name of the board', here: 'Pinning here', choose: 'Choose', counted: '{m} of {n} owned', put: 'Pin', takeOff: 'Unpin', remove: 'Delete this board', sure: 'Delete it?', yes: 'Delete', no: 'Keep', fold: 'Fold the boards', unfold: 'Open the boards', empty: 'Pin something with +',
	missing: 'Still missing', toBuy: 'To buy ({n})', toCraft: 'To craft ({n})', without: '{n} to get another way',
	dyeing: 'Dye', dyeWays: { finished: 'Finished', dyes: 'Dyes' }, backToList: '‹ List', original: 'Original colour', colourCount: '{n} colours', haveDye: 'I have this dye', dyesHad: 'Dyes I have', noPattern: 'No pattern', dyeNow: 'Colour now: ', colourOnBoard: 'You are choosing the colour of something on your board.', dyesUsed: 'Dyes used', noGrade: 'No rarity', pinned: '{n} pinned',
	colours: { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink', brown: 'Brown', white: 'White', grey: 'Grey', black: 'Black' },
	given: 'Registered', allOfIt: 'All of it', wholeSet: 'Complete', setGives: 'What the whole set gives', season: 'Season', lunker: 'Lunker', noStar: 'No star', noPicture: 'No picture',
	forms: 'Colours and forms', failed: 'This could not be saved on your device.', noScript: 'Please turn on JavaScript to use this screen.'
};
/** Other languages are not written yet: they get English, and the page says so in its `lang`. */
export const bookWords = (locale: Locale): { words: BookWords; lang: 'ja' | 'en' } => (locale === 'ja' ? { words: ja, lang: 'ja' } : { words: en, lang: 'en' });
