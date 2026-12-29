import type { ViewId } from '../contracts/views.ts';
import { SONGS } from '../search-address.ts';

/**
 * The places of the Waystation, in the order of the page. They are ways into the 23 views and never the only ones:
 * the menu has every view. `path`: after the language.
 */
export const PLACES = [
	{ id: 'world', path: 'guide/world', title: { ja: '世界と物語', en: 'World and stories' }, line: { ja: '世界観・住人・ストーリー', en: 'Lore, residents, tales' } },
	{ id: 'start', path: 'guide/start', title: { ja: 'はじめてガイド', en: 'First steps' }, line: { ja: '遊びのしくみ', en: 'How the game works' } },
	{ id: 'items', path: 'items', title: { ja: 'アイテム図鑑', en: 'Item catalog' }, line: { ja: '手に入れ方・作り方・使い道', en: 'How to get, make and use' } },
	{ id: 'furniture', path: 'items?kind=furniture', title: { ja: '家具と飾りつけ', en: 'Furniture and homes' }, line: { ja: '置き方・組み合わせ', en: 'Placing and combining' } },
	{ id: 'fashion', path: 'items/studio?for=outfit', title: { ja: 'ファッション', en: 'Fashion' }, line: { ja: '着せかえて見る', en: 'Try outfits on' } },
	{ id: 'photos', path: 'gallery', title: { ja: 'みんなの写真', en: 'Photos' }, line: { ja: '見る・見せる', en: 'See and share' } },
	{ id: 'questions', path: 'community/questions', title: { ja: '質問広場', en: 'Questions' }, line: { ja: '聞く・答える', en: 'Ask and answer' } },
	{ id: 'songs', path: `items${SONGS}`, title: { ja: '曲の試聴', en: 'Listen to songs' }, line: { ja: '買う前に聴く', en: 'Hear before you buy' } },
	{ id: 'records', path: 'items/collection', title: { ja: '収集・個人記録', en: 'My records' }, line: { ja: '集めたもの・メモ', en: 'What you have, and notes' } }
] as const satisfies readonly { id: string; path: string; title: { ja: string; en: string }; line: { ja: string; en: string } }[];
export type PlaceId = (typeof PLACES)[number]['id'];
/** A place where somebody lives. At the other ones a sign leads straight to the page. */
export type HostedId = Exclude<PlaceId, 'records'>;
export const isHosted = (id: PlaceId | 'home'): id is HostedId => id !== 'records' && id !== 'home';

/** Which place stands behind a page. */
const BEHIND: Record<ViewId, PlaceId> = {
	G01: 'start',
	G02: 'start',
	G03: 'start',
	G04: 'start',
	G05: 'world',
	G06: 'items',
	G07: 'items',
	G08: 'furniture',
	G09: 'start',
	G10: 'questions',
	G11: 'world',
	G12: 'questions',
	G13: 'start',
	G14: 'world',
	G15: 'questions',
	I01V: 'items',
	I02V: 'items',
	I03V: 'records',
	I04V: 'fashion',
	A01: 'photos',
	C01: 'questions',
	C02: 'questions',
	C03: 'questions'
};
/** The reader's own boards. Without `for` the address leads to the outfits. */
export const BOARDS = 'items/studio?for=boards';
export const placeBehind = (view: ViewId | null, songs = false): PlaceId | 'home' => (songs ? 'songs' : view ? BEHIND[view] : 'home');
