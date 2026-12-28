import type { ItemLink, LinkKind } from './contracts/item-links.ts';
import { statesEn, statesJa } from './messages-states.ts';

type Kinds = Record<LinkKind, string>;
type Lists = Record<NonNullable<ItemLink['list']>, string>;
/** Interface texts about where an item comes from and what it is for, beyond the lists. Our own words. */
export const itemLinksEn = {
	kind: {
		available_from_the_start: 'There from the start',
		level_opens: 'Opens with a level',
		house_level_opens: 'Opens with a level of the house',
		membership_opens: 'Opens with the membership of the Cozy Club',
		own_colour_of: 'The color of this item',
		quest_of_its_gate: 'A quest that has to do with it',
		chosen_from_list: 'Chosen from a list',
		acquire_recycle: 'From recycling other items',
		acquire_collect: 'From handing in other items',
		shop_section: 'In a section of these shops',
		cost_of_buy: 'Paid when buying these',
		cost_of_craft: 'Used when crafting these',
		recycle_for: 'Recycling it gives',
		collect_for: 'Handing it in gives',
		dyes: 'As a dye',
		needed_by: 'Needed for',
		own_colour: 'Gives its own color as a dye',
		unlocks: 'Has to be unlocked before these can be used',
		dye_of_station: 'Dye of these places',
		step_of_tool: 'Enhancement of this tool',
		song_for: 'These things play this song or join in'
	} satisfies Kinds as Kinds,
	/** `entries` counts what the game files name, and most of it is not on this site. */
	entries: {
		acquire_recycle: (n: number) => `Entries in the game files that give it: ${n}`,
		acquire_collect: (n: number) => `Entries in the game files that give it: ${n}`,
		dyes: (n: number) => `Entries in the game files that take it: ${n}`,
		other: (n: number) => `Entries in the game files: ${n}`
	},
	/** Several conditions of which none can be named: the number of entries for each. */
	nameless: (conditions: number, entries: string) => `Entries in the game files for ${conditions} conditions that have no name here: ${entries}`,
	entriesNote: 'Entries also include things that are not published here. There is no list of them.',
	colours: { item: 'For the item', accent: 'For the accent color', part: 'For a part' },
	/** What stands in the program of the game is about its lists, not about what a player gets. */
	listNote: `This is what the lists of the game show (${statesEn.program}).`,
	list: { gestures: 'Gestures', gestures_with_a_friend: 'Gestures with a friend', moods: 'Moods', badges: 'Badges of the profile' } satisfies Lists as Lists,
	/** The condition follows. */
	oneKind: (n: number) => `One kind of item that meets a condition. ${n === 1 ? '1 item on this site meets it' : `${n} items on this site meet it`}.`,
	oneKindNote: 'The game files do not say which kind it is.',
	oneOf: 'One of',
	ownColourNote: `The item and its dye are one entry here. Dye stations list the color only for a player who has the item (${statesEn.program}). It was not checked in the game.`,
	songNote: 'What a player gets when a thing plays or joins in is not confirmed.',
	/** Of one ID, such as a thing in several sizes. */
	severalSettings: 'The game files have several settings for this item. Not every line belongs to each of them.',
	/** In a list of the page: what this release has no field for. */
	field: 'recycling, handing in, what it dyes, what needs it',
	stations: 'Where it may be made',
	stationsField: 'where it may be made'
};

export const itemLinksJa: typeof itemLinksEn = {
	kind: {
		available_from_the_start: '最初から使えるもの',
		level_opens: 'レベルで使えるようになるもの',
		house_level_opens: '家のレベルで使えるようになるもの',
		membership_opens: 'Cozy Clubの会員が使えるもの',
		own_colour_of: '次のアイテムに付いてくる色',
		quest_of_its_gate: '関係するクエスト',
		chosen_from_list: '一覧から選んで使うもの',
		acquire_recycle: 'ほかのアイテムのリサイクルで入手',
		acquire_collect: 'ほかのアイテムの引き渡しで入手',
		shop_section: '売り場の区分に載っている店',
		cost_of_buy: '購入の支払いに使うもの',
		cost_of_craft: '制作に使うもの',
		recycle_for: 'リサイクルで得られるもの',
		collect_for: '引き渡しで得られるもの',
		dyes: '染料としての用途',
		needed_by: '必要とするもの',
		own_colour: 'このアイテムの色を染料として解放',
		unlocks: '先にこれの解放が必要なもの',
		dye_of_station: '染料として使う場所',
		step_of_tool: 'これで強化する道具',
		song_for: 'この曲を演奏するもの・一緒に演奏するもの'
	},
	entries: {
		acquire_recycle: (n) => `これが得られるゲームデータ上の項目: ${n}件`,
		acquire_collect: (n) => `これが得られるゲームデータ上の項目: ${n}件`,
		dyes: (n) => `これを使えるゲームデータ上の項目: ${n}件`,
		other: (n) => `ゲームデータ上の項目: ${n}件`
	},
	nameless: (conditions, entries) => `ここに名称のない条件${conditions}種類の、それぞれのゲームデータ上の項目: ${entries}件`,
	entriesNote: '項目の件数には、ここで公開していないものも含みます。項目の一覧はありません。',
	colours: { item: '全体の色', accent: 'アクセントカラー', part: '一部の色' },
	listNote: `ゲーム内の一覧に表示される条件です(${statesJa.program})。`,
	list: { gestures: 'しぐさ', gestures_with_a_friend: 'フレンドとのしぐさ', moods: '気分', badges: 'プロフィールのバッジ' },
	oneKind: (n) => `条件に合うアイテムのうち1種類。このサイトで条件に合うものは${n}件です。`,
	oneKindNote: 'どの種類になるかはゲームデータに記載がありません。',
	severalSettings: 'このアイテムにはゲームデータ上の設定が複数あります。すべての行がそれぞれの設定に当てはまるとは限りません。',
	oneOf: '次のうちのひとつ',
	ownColourNote: `このサイトでは、アイテムとその染料は同じ項目です。染色できる場所の一覧にこの色が出るのは、このアイテムを持つプレイヤーだけです(${statesJa.program})。ゲーム内では確かめていません。`,
	songNote: '演奏によってプレイヤーが何を得られるかは未確認です。',
	field: 'リサイクル、引き渡し、染料としての用途、これを必要とするもの',
	stations: '制作できる可能性がある場所',
	stationsField: '制作できる可能性がある場所'
};
