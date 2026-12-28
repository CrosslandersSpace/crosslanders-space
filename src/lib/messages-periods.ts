/** Interface texts about how often something comes, and about words of days. Our own words. */
export const periodsEn = {
	about: {
		beacon_offering: 'Offerings to the beacon',
		festival_quests: 'Quests of a festival',
		friend_gems: 'Gems from meeting others',
		tournament: 'Tournament',
		other: 'Something that the text names'
	},
	period: { daily: 'every day', weekly: 'every week', hourly: 'every hour', monthly: 'every month' },
	meaning: {
		starts: (period: string) => `starts ${period}`,
		comes_again: (period: string) => period,
		limit: (period: string) => `has a limit for ${period}`,
		used_up: (period: string) => `is used up ${period}`,
		day_changes: (period: string) => `changes with the date (${period})`
	},
	note: 'A text of the game says so. When exactly it starts anew is not confirmed.',
	/** Behind words about days. */
	ends: {
		quest: 'In the game files this objective ends when this quest is finished, not with a date:',
		unlock: 'In the game files this objective ends when something is unlocked, not with a date.',
		listedBy: 'Quests that list it:',
		other: 'In the game files no date ends this objective.'
	},
	flag: 'The game files mark this quest with a setting that only quests with such words have. That it is about days is inferred.'
};
export const periodsJa: typeof periodsEn = {
	about: {
		beacon_offering: 'ビーコンへの供物',
		festival_quests: '祭典のクエスト',
		friend_gems: 'ほかのプレイヤーとの交流で得る宝石',
		tournament: '大会',
		other: '文中で触れているもの'
	},
	period: { daily: '毎日', weekly: '毎週', hourly: '1時間ごと', monthly: '毎月' },
	meaning: {
		starts: (period) => `開始は${period}`,
		comes_again: (period) => period,
		limit: (period) => `上限は${period}`,
		used_up: (period) => `使い切り(${period})`,
		day_changes: (period) => `日付とともに変わる(${period})`
	},
	note: 'ゲーム内の文章にある内容です。いつ切り替わるかは未確認です。',
	ends: {
		quest: 'ゲームデータでは、この目標は日付ではなく、次のクエストの完了で終わります:',
		unlock: 'ゲームデータでは、この目標は日付ではなく、あるものの解放で終わります。',
		listedBy: 'それを挙げているクエスト:',
		other: 'ゲームデータでは、この目標は日付では終わりません。'
	},
	flag: 'ゲームデータでは、このような文言があるクエストだけに付く設定が、このクエストにも付いています。日に関する設定だという点は推定です。'
};
