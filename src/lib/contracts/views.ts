/** The 23 logical views. The IDs are stable; paths are provisional and only defined here. */
export const AXES = ['guide', 'items', 'gallery', 'community'] as const;
export type Axis = (typeof AXES)[number];

type Definition = {
	id: string;
	axis: Axis;
	path: string;
	/** Whether a public ID follows the path. */
	entityId: 'none' | 'optional' | 'required';
	title: { ja: string; en: string };
};

export const VIEWS = [
	{ id: 'G01', axis: 'guide', path: 'guide/start', entityId: 'none', title: { ja: 'はじめてガイド', en: 'First steps' } },
	{ id: 'G02', axis: 'guide', path: 'guide/quests', entityId: 'none', title: { ja: 'クエスト一覧', en: 'Quests' } },
	{ id: 'G03', axis: 'guide', path: 'guide/quests', entityId: 'required', title: { ja: 'クエスト詳細', en: 'Quest' } },
	{ id: 'G04', axis: 'guide', path: 'guide/tasks', entityId: 'optional', title: { ja: 'お使い・懸賞', en: 'Errands and bounties' } },
	{ id: 'G05', axis: 'guide', path: 'guide/people', entityId: 'optional', title: { ja: '人物・ギフト', en: 'People and gifts' } },
	{ id: 'G06', axis: 'guide', path: 'guide/economy', entityId: 'none', title: { ja: '商人・通貨', en: 'Merchants and currencies' } },
	{ id: 'G07', axis: 'guide', path: 'guide/crafting', entityId: 'optional', title: { ja: '制作・採取', en: 'Crafting and gathering' } },
	{ id: 'G08', axis: 'guide', path: 'guide/living', entityId: 'none', title: { ja: '家具と飾りつけ', en: 'Furniture and homes' } },
	{ id: 'G09', axis: 'guide', path: 'guide/guild', entityId: 'none', title: { ja: 'ギルド・供物', en: 'Guilds and offerings' } },
	{ id: 'G10', axis: 'guide', path: 'guide/activities', entityId: 'optional', title: { ja: '活動・祭典', en: 'Activities and festivals' } },
	{ id: 'G11', axis: 'guide', path: 'guide/explore', entityId: 'optional', title: { ja: '探索・移動', en: 'Exploring and travel' } },
	{ id: 'G12', axis: 'guide', path: 'guide/social', entityId: 'none', title: { ja: '交流・エモート', en: 'Social and emotes' } },
	{ id: 'G13', axis: 'guide', path: 'guide/help', entityId: 'optional', title: { ja: '遊び方・設定', en: 'Controls and settings' } },
	{ id: 'G14', axis: 'guide', path: 'guide/world', entityId: 'none', title: { ja: '世界と物語', en: 'World and stories' } },
	{ id: 'G15', axis: 'guide', path: 'guide/news', entityId: 'optional', title: { ja: 'ゲーム内の告知文', en: 'Notices in the game' } },
	{ id: 'I01V', axis: 'items', path: 'items', entityId: 'none', title: { ja: 'アイテム図鑑', en: 'Item catalog' } },
	{ id: 'I02V', axis: 'items', path: 'items', entityId: 'required', title: { ja: 'アイテム詳細', en: 'Item' } },
	{ id: 'I03V', axis: 'items', path: 'items/collection', entityId: 'none', title: { ja: '収集・個人記録', en: 'Collections and records' } },
	{ id: 'I04V', axis: 'items', path: 'items/studio', entityId: 'none', title: { ja: 'ムードボード・試着', en: 'Mood board and outfits' } },
	{ id: 'A01', axis: 'gallery', path: 'gallery', entityId: 'none', title: { ja: 'みんなの写真', en: 'Photos' } },
	{ id: 'C01', axis: 'community', path: 'community/questions', entityId: 'none', title: { ja: '質問広場', en: 'Questions' } },
	{ id: 'C02', axis: 'community', path: 'community/tips', entityId: 'none', title: { ja: 'Tips', en: 'Tips' } },
	{ id: 'C03', axis: 'community', path: 'community/issues', entityId: 'none', title: { ja: 'Issues', en: 'Issues' } }
] as const satisfies readonly Definition[];

export type ViewId = (typeof VIEWS)[number]['id'];
export type View = Definition & { id: ViewId };

/** An ID in a URL: digits only, in one spelling. Internal names can never be a path. */
const ENTITY_ID = /^[1-9][0-9]{0,15}$/;

export function resolveView(path: string): { view: View; entityId: string | null } | null {
	const plain = VIEWS.find((v) => v.path === path && v.entityId !== 'required');
	if (plain) return { view: plain, entityId: null };
	const cut = path.lastIndexOf('/');
	const last = path.slice(cut + 1);
	if (cut < 0 || !ENTITY_ID.test(last)) return null;
	const detail = VIEWS.find((v) => v.path === path.slice(0, cut) && v.entityId !== 'none');
	return detail ? { view: detail, entityId: last } : null;
}

export function viewById(id: ViewId): View {
	return VIEWS.find((v) => v.id === id)!;
}
