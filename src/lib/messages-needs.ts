import type { NeedGoal } from './contracts/item-needs.ts';

/** What a thing takes after it is there. The files list all of it, never what a player still has to give. */
export const needsEn = {
	goal: {
		repair_storm_damage: 'Repair after a storm',
		tree_medicine: 'Medicine for the tree',
		clear_overgrowth: 'To clear it',
		extend_life: 'To extend its life'
	} satisfies Record<NeedGoal, string> as Record<NeedGoal, string>,
	/** Of a material. */
	repair: 'Needed for repairs after a storm',
	care: 'Needed to look after these',
	/** The game files have two lists for one thing, and do not say which one a player gets. */
	which: 'Which one applies is not confirmed',
	things: (n: number) => `${n} items`
};
export const needsJa: typeof needsEn = {
	goal: {
		repair_storm_damage: '嵐のあとの修理',
		tree_medicine: '木に使う薬',
		clear_overgrowth: '取り除く',
		extend_life: '寿命を延ばす'
	},
	repair: '嵐のあとの修理に必要',
	care: '手入れに必要',
	which: 'どちらになるかは未確認',
	things: (n) => `${n}種類`
};
