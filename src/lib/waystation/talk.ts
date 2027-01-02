import type { WorldTopic } from '../contracts/articles.ts';
import type { HostedId } from './places.ts';

export type { HostedId };

export type Words = { ja: string; en: string };
/** `asks`: what the reader can ask, with the answer. `folk`: asked about the residents. `doors`: pages of the site, after the language. */
type Talk = {
	who: Words;
	hi: Words;
	asks?: readonly { /** In the address. */ id: string; ask: Words; answer: Words; /** Articles say more about it. */ topic?: WorldTopic }[];
	folk?: { ask: Words; answer: Words };
	doors: readonly { path: string; words: Words }[];
};

/**
 * What the residents say on the island. It is written for this site; what it says about the game rests on the texts of
 * the game (16.0.2). The names are the official ones.
 */
const talk = {
	world: {
		who: { ja: 'ユードラ', en: 'Eudora' },
		hi: { ja: 'ようこそ、わたしたちのウェイステーションへ。どこへでもご案内しますし、この世界のお話もできますよ。', en: 'Welcome to our Waystation! I can show you around, or tell you about this world.' },
		asks: [
			{
				id: 'crosslands',
				topic: 'overview',
				ask: { ja: 'クロスランドって？', en: 'What are the Crosslands?' },
				answer: {
					ja: '雲の上に広がる、人間と精霊の世界の境目です。足もとは雲の海で、釣りもできます。下の世界（下界）からやって来た人も暮らしています。',
					en: 'A place above the clouds, where the world of people meets the world of spirits. Below you is the Cloud Sea, and you can even fish in it. Some of us came up from the Lowlands, the world below.'
				}
			},
			{
				id: 'spirits',
				topic: 'spirits',
				ask: { ja: '精霊って何者？', en: 'What are spirits?' },
				answer: {
					ja: 'この地をさまよう、不思議な存在です。困っている精霊は、薬・音楽・ダンスなどで助けられます。怒りをぶつけたいだけの「荒ぶる精霊」もいて、できるのは音楽で気をそらすことくらいです。',
					en: 'Mysterious beings that wander this land. One in trouble can be helped, with a potion, music or a dance for example. Raging Spirits are simply angry: music can draw their attention away, and not much more can be done.'
				}
			},
			{
				id: 'waystation',
				ask: { ja: 'ウェイステーションって？', en: 'What is a Waystation?' },
				answer: {
					ja: 'プレイヤーが集まって暮らす、共同の拠点です。真ん中のビーコンが、みんなのエネルギーで嵐から守っています。メンバーになる手続きは、わたしが受けつけます。',
					en: 'A home that players share. The Beacon in the middle protects it from the storm with the energy that everybody brings. If you want to become a member, talk to me there.'
				}
			},
			{
				id: 'wilderness',
				ask: { ja: '荒野ってどんな所？', en: 'What is the Wilderness?' },
				answer: {
					ja: 'トラムで行く場所です。嵐の影響で行き先が入れ替わり、次に変わる日はゲームの地図に出ています。大精霊にも会えます。',
					en: 'A place you reach by trolley. Because of the storms the destination changes; the map in the game shows when. You can meet Major Spirits there.'
				}
			},
			{
				id: 'beginning',
				ask: { ja: '物語はどう始まる？（ネタバレなし）', en: 'How does the story begin? (no spoilers)' },
				answer: {
					ja: 'あなたは、クロスランドに着いたばかりの新入り。落ちてきて傷ついた精霊「マヤ」に出会い、治す方法を探すうちに、住人たちと知り合っていきます。',
					en: 'You have only just arrived in the Crosslands. You meet Maya, a spirit who fell and was hurt, and while you look for a way to heal Maya, you get to know the residents.'
				}
			}
		],
		folk: { ask: { ja: '住人のことを教えて', en: 'Tell me about the residents' }, answer: { ja: '誰のことを聞きたいですか？', en: 'Who would you like to hear about?' } },
		doors: [{ path: 'guide/world', words: { ja: 'もっと詳しく', en: 'Read more' } }]
	},
	start: {
		who: { ja: 'ニビット', en: 'Nibbit' },
		hi: { ja: '困りごとは、ワタクシの案内板へ！', en: 'Lost? My signpost and I are at your service!' },
		asks: [
			{
				id: 'gathering',
				ask: { ja: '素材はどう集める？', en: 'How do I gather materials?' },
				answer: {
					ja: '道具を使って採ります。使うほど熟練度が上がり、上がったら鍛冶場で強化できます。',
					en: 'You gather with tools. Using a tool raises its expertise, and with enough of it a forge can upgrade the tool.'
				}
			},
			{
				id: 'friendship',
				ask: { ja: '住民と仲良くなるには？', en: 'How do I befriend residents?' },
				answer: {
					ja: 'ギフトを渡すか、クエストを手伝うと、親密度が上がります。段階が上がると、報酬や新しいクエストが解放されます。',
					en: 'Give gifts or help with quests to raise your Relationship Level. A new level unlocks rewards and new quests.'
				}
			},
			{
				id: 'crafting',
				ask: { ja: '物はどう作る？', en: 'How do I craft things?' },
				answer: {
					ja: '作業台にレシピを入れ、素材を使って作ります。レシピは、レシピのかけらをウェイステーションの作業台に出して増やします。',
					en: 'Install a recipe at a crafting station and use your materials. Contribute Recipe Fragments to the stations of a Waystation for new recipes.'
				}
			},
			{
				id: 'home',
				ask: { ja: '家はどう飾る？', en: 'How do I decorate my home?' },
				answer: {
					ja: '「建築モード」で、持ち物や保管庫の家具を置きます。置いた物は、あとから動かせます。',
					en: 'Open Build Mode and place items from your inventory or storage. You can move them later.'
				}
			},
			{
				id: 'fashion',
				ask: { ja: '見た目を変えるには？', en: 'How do I change my looks?' },
				answer: {
					ja: '服は、メニューの「キャラクター」にあるワードローブで着替えます。基本の見た目は、カスタマイズミラーで変えられます。',
					en: 'Change clothes in the wardrobe, under Character in the menu. The Character Customization Mirror changes your character base.'
				}
			},
			{
				id: 'money',
				ask: { ja: 'コインはどう稼ぐ？', en: 'How do I earn coins?' },
				answer: {
					ja: '嵐の残骸をリサイクルすると、コインになります。トラムの駅の近くでできます。',
					en: 'Recycle storm salvage for coins, near a trolley station.'
				}
			},
			{
				id: 'wilds',
				ask: { ja: '荒野ってどう歩く？', en: 'How does the Wilderness work?' },
				answer: {
					ja: 'トラムで行く、素材や精霊に出会える場所です。行き先は、ときどき新しい場所へ切り替わります。',
					en: 'A place of materials and spirits that you reach by trolley. From time to time the trolley changes to a new destination.'
				}
			},
			{
				id: 'together',
				ask: { ja: 'ほかの人と遊ぶには？', en: 'How do I play with others?' },
				answer: {
					ja: '話しかけて、会う約束を申し込みます。受けてもらえると、影のようだった相手の姿が分かり、友達リストでつながれます。',
					en: 'Interact with somebody to send a meeting invitation. If it is accepted, the silhouette becomes a person, and the Friends List keeps you in touch.'
				}
			},
			{
				id: 'renewal',
				ask: { ja: 'いつ、何が新しくなる？', en: 'What renews, and when?' },
				answer: {
					ja: 'クエストやギフトの回数は、毎日新しくなります。',
					en: 'Quests and gifts renew every day.'
				}
			},
			{
				id: 'stuck',
				ask: { ja: 'クエストで迷ったら？', en: 'What if a quest has me stuck?' },
				answer: {
					ja: 'ゲーム内の自販機で「クエストのヒント」を買えます。使う前に、知りたいクエストをピン留めします。それでも分からなければ、質問広場でさがしてください。',
					en: 'Buy a Quest Hint at a vending machine in the game. Pin the quest before you use it. If you are still stuck, look among the questions here.'
				}
			}
		],
		doors: [
			{ path: 'guide/start', words: { ja: 'はじめてガイドを開く', en: 'Open the guide' } },
			{ path: 'community/questions', words: { ja: '質問広場できく', en: 'Ask the others' } }
		]
	},
	items: {
		who: { ja: 'キャンドルウィック', en: 'Candlewic' },
		hi: { ja: 'どんなアイテムも、目録にのっていますよ。', en: 'Every item has its place in my catalog.' },
		doors: [{ path: 'items', words: { ja: '図鑑をひらく', en: 'Open the catalog' } }]
	},
	furniture: {
		who: { ja: 'ルーミー', en: 'Roomie' },
		hi: { ja: '家具はひとつずつ、3Dで回して見られるよ。', en: 'Turn each piece around in 3D before you buy.' },
		doors: [
			{ path: 'items?kind=furniture', words: { ja: '家具をえらぶ', en: 'Pick a piece' } },
			{ path: 'guide/living', words: { ja: '飾りつけのしくみ', en: 'How decorating works' } }
		]
	},
	fashion: {
		who: { ja: '洋服のクマ', en: 'Clothing Bear' },
		hi: { ja: '組み合わせも、染め色も。買う前に着てみよう。', en: 'Outfits and dyes: try them on before you buy.' },
		doors: [{ path: 'items/studio?for=outfit', words: { ja: '着せかえてみる', en: 'Try outfits on' } }]
	},
	photos: {
		who: { ja: '絵描きのクマ', en: 'Painter Bear' },
		hi: { ja: 'みんなのスクショや動画を貼る掲示板だよ。', en: 'A board for everybody’s screenshots and videos.' },
		doors: [{ path: 'gallery', words: { ja: '掲示板を見る', en: 'See the board' } }]
	},
	questions: {
		who: { ja: 'マージ', en: 'Marj' },
		hi: { ja: 'きいても、教えても。お茶でもどうぞ。', en: 'Ask or answer, and have some tea.' },
		doors: [{ path: 'community/questions', words: { ja: '質問と答えを見る', en: 'See questions and answers' } }]
	},
	songs: {
		who: { ja: 'DJ ファズE', en: 'DJ Fuzz E' },
		hi: { ja: '高い曲を買う前に、聴いてたしかめる。', en: 'Hear a song before you spend a fortune on it.' },
		doors: [{ path: 'items?songs=all', words: { ja: '曲をえらぶ', en: 'Pick a song' } }]
	}
} as const satisfies Record<HostedId, Talk>;

export const TALK: Record<HostedId, Talk> = talk;
/** What can be asked at a place. */
export type AskId<K extends HostedId> = (typeof talk)[K] extends { asks: readonly { id: infer I extends string }[] } ? I : never;

/** Who lives in the Crosslands, as far as one may know from the beginning. */
const folk = [
	{ who: { ja: 'ユードラ', en: 'Eudora' }, about: { ja: 'ウェイステーションの案内役。メンバーの手続きや、装飾者・建築家の認定を受けもつクマ。', en: 'The bear who looks after the Waystation: membership, and who may decorate and build.' } },
	{ who: { ja: 'ニビット', en: 'Nibbit' }, about: { ja: '村の統括管理責任者を名のるクマ。新聞売店もいとなむ。', en: 'A bear with a grand title in the running of the village, and a newsstand.' } },
	{ who: { ja: 'ルーミー', en: 'Roomie' }, about: { ja: 'あなたの家の同居クマ。インテリアの相談役で、昼寝スポットにくわしい。', en: 'The bear you share your home with. Good for advice on interiors, and an expert on places to nap.' } },
	{ who: { ja: 'キャンドルウィック', en: 'Candlewic' }, about: { ja: '図書館の司書長。クロスランドのあらゆるつながりを目録にまとめている。', en: 'Head of the library, at work on a catalog of everything that is connected in the Crosslands.' } },
	{ who: { ja: 'マージ', en: 'Marj' }, about: { ja: '喫茶店の主人。おしゃべりとジャスミンティーで迎えてくれる。', en: 'Keeps the tea house and welcomes you with a chat and jasmine tea.' } },
	{ who: { ja: 'カース', en: 'Kasu' }, about: { ja: '村の心の導き手。精霊と心を通わせられる、数少ない人間のひとり。', en: 'A guide for the hearts of the village, and one of the few people who can feel with spirits.' } },
	{ who: { ja: 'ジュール', en: 'Joule' }, about: { ja: '村の主任エンジニア。直せないものはない。', en: 'Chief engineer of the village. There is nothing Joule cannot repair.' } },
	{ who: { ja: 'アマノ', en: 'Amano' }, about: { ja: 'フラッファローのモリーナと旅する世捨て人。嵐のデータを10年以上集めている。', en: 'A hermit who travels with a fluffalo and has collected data on the storm for more than ten years.' } },
	{ who: { ja: 'カンパン', en: 'Hardtack' }, about: { ja: 'クラウド埠頭に入りびたる海賊のクマ。話はいつも大げさ。', en: 'A pirate bear who hangs around the pier. Every story grows in the telling.' } },
	{ who: { ja: 'タニス', en: 'Tanice' }, about: { ja: '下界から来たばかりの音楽家。その音は精霊たちに届いた。', en: 'A musician who has only just come from the Lowlands. The spirits heard the music.' } },
	{ who: { ja: 'DJ ファズE', en: 'DJ Fuzz E' }, about: { ja: '音楽で人を集め、みんなを踊らせるのが使命のクマ。', en: 'A bear with one mission: bring people together and get everybody dancing.' } },
	{ who: { ja: 'ルディ', en: 'Rudi' }, about: { ja: '冒険者ギルド「自由民連合」の立ち上げ人。', en: 'Founder of a guild of adventurers.' } },
	{ who: { ja: 'ルナ', en: 'Luna' }, about: { ja: '荒野が姿を変える場所を旅するクマ。', en: 'A bear who travels where the Wilderness changes its shape.' } }
] as const satisfies { who: Words; about: Words }[];
export const FOLK: readonly { who: Words; about: Words }[] = folk;
export type FolkName = (typeof folk)[number]['who']['en'];
