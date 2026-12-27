import type { LinkKind } from './contracts/item-links.ts';

type Kinds = Record<LinkKind, string>;
/** Interface texts about where an item comes from and what it is for, beyond the lists. Our own words. */
export const itemLinksEn = {
	kind: {
		acquire_recycle: 'From recycling other items',
		acquire_collect: 'From handing in other items',
		shop_section: 'In a section of these shops',
		recycle_for: 'Recycling it gives',
		collect_for: 'Handing it in gives',
		dyes: 'As a dye',
		needed_by: 'Needed for',
		unlocks: 'Has to be unlocked before these can be used',
		dye_of_station: 'Dye of these places',
		step_of_tool: 'Step of this tool',
		song_for: 'Song for these things'
	} satisfies Kinds as Kinds,
	/** `entries` counts what the game files name, and most of it is not on this site. */
	entries: {
		acquire_recycle: (n: number) => `Entries in the game files that give it: ${n}`,
		acquire_collect: (n: number) => `Entries in the game files that give it: ${n}`,
		dyes: (n: number) => `Entries in the game files that take it: ${n}`,
		other: (n: number) => `Entries in the game files: ${n}`
	},
	entriesNote: 'Entries also include things that are not published here. There is no list of them.',
	colours: { item: 'For the item', accent: 'For the accent color', part: 'For a part' },
	/** The condition follows. */
	oneKind: (n: number) => `One kind of item that meets a condition. ${n === 1 ? '1 item on this site meets it' : `${n} items on this site meet it`}.`,
	oneKindNote: 'The game files do not say which kind it is.',
	oneOf: 'One of',
	/** In a list of the page: what this release has no field for. */
	sources: 'recycling and handing in as a source, and shop sections',
	uses: 'what recycling and handing in give, what it dyes and what needs it',
	stations: 'Where it may be made',
	stationsField: 'where it may be made'
};

export const itemLinksJa: typeof itemLinksEn = {
	kind: {
		acquire_recycle: 'ほかのアイテムのリサイクルで入手',
		acquire_collect: 'ほかのアイテムの引き渡しで入手',
		shop_section: '売り場の区分に載っている店',
		recycle_for: 'リサイクルで得られるもの',
		collect_for: '引き渡しで得られるもの',
		dyes: '染料としての用途',
		needed_by: '必要とするもの',
		unlocks: '先にこれの解放が必要なもの',
		dye_of_station: '染料として使う場所',
		step_of_tool: 'これを手順に含む道具',
		song_for: '曲として反応するもの'
	},
	entries: {
		acquire_recycle: (n) => `これが得られるゲームデータ上の項目: ${n}件`,
		acquire_collect: (n) => `これが得られるゲームデータ上の項目: ${n}件`,
		dyes: (n) => `これを使えるゲームデータ上の項目: ${n}件`,
		other: (n) => `ゲームデータ上の項目: ${n}件`
	},
	entriesNote: '項目の件数には、ここで公開していないものも含みます。項目の一覧はありません。',
	colours: { item: '全体の色', accent: 'アクセントカラー', part: '一部の色' },
	oneKind: (n) => `条件に合うアイテムのうち1種類。このサイトで条件に合うものは${n}件です。`,
	oneKindNote: 'どの種類になるかはゲームデータに記載がありません。',
	oneOf: '次のうちのひとつ',
	sources: 'リサイクル・引き渡しによる入手と、店の売り場の区分',
	uses: 'リサイクル・引き渡しで得られるもの、染められるもの、これを必要とするもの',
	stations: '制作できる可能性がある場所',
	stationsField: '制作できる可能性がある場所'
};
