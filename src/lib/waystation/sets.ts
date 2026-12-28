/** The sets of furniture that can stand in the garden of the island. The names are the official ones. */
export const SET_NAMES = {
	wild: { ja: 'ワイルドフラワーシーズンのセット', en: 'Wildflower Season Set' },
	witch: { ja: '魔女風セット', en: 'Witchy Set' },
	cafe: { ja: '喫茶店セット', en: 'Tea House Set' },
	swamp: { ja: '沼地セット', en: 'Swamp Set' }
} as const;
export type SetId = keyof typeof SET_NAMES;
export const SET_IDS = Object.keys(SET_NAMES) as SetId[];
