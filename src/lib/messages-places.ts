/** Words of the screens for merchants, the waystation and the other lists of the guide. */
export const placesEn = {
	choose: 'Choose from the list',
	/** A field in sight. */
	find: 'Search this list',
	/** The end of the menu: pages that few look for. */
	rest: 'More pages',
	/** At the easels, where photos of players will be. */
	photos: 'This is where your photos will hang. You cannot send any yet, so the board is still empty.',
	merchants: {
		currencies: 'Pay with',
		all: 'Merchants',
		/** Of one merchant. */
		offers: (n: number) => `${n} things`,
		sells: 'Sells',
		/** Of a currency. */
		takers: 'Where you can spend it',
		/** Offers whose price has no picture: a choice, or a condition. */
		others: 'Also',
		/** Who sells is not in the game files. */
		nameless: 'Merchant not confirmed',
		/** Of shops that a reader cannot tell apart. */
		same: (n: number) => `The game files have ${n} such shops with exactly these things.`,
		/** One thing at one price in several entries. */
		entries: 'The game files list some things several times at the same price, without saying what sets them apart. Each stands here once.',
		/** Beside a picture of one of them. */
		oneOf: (n: number) => `any of ${n} kinds`,
		/** Between two things that hold together. */
		and: ', ',
		toPerson: 'Friendship and gifts'
	},
	guild: {
		beacon: 'Beacon',
		charge: 'Charge',
		/** What a level is called, and how much it takes. */
		points: 'Energy points',
		pointsNote: 'The points are given per level, not added up. The game files do not say what counts as one point.',
		states: 'What the beacon says, and what it means',
		/** The levels at which a text is shown. */
		at: (from: number, to: number) => (from === to ? `Charge ${from}` : `Charge ${from}–${to}`),
		statesNote: 'The game shows one of these depending on the charge and on how much was given that day. This site cannot see which one is shown now.',
		allStates: 'All texts, by list',
		beaconGifts: 'For the beacon',
		friends: 'For residents and spirits',
		friendsNote: 'Who likes what is on the page of each thing and of each resident.',
		players: 'For other players',
		others: 'Others',
		/** Below a picture. */
		friendFrom: (level: number) => `Friend level ${level} and up`,
		counts: (points: number) => (points === 1 ? '+1 point' : `+${points} points`),
		may: 'What the role may do'
	}
};
export const placesJa: typeof placesEn = {
	choose: '一覧から選ぶ',
	find: 'この一覧から探す',
	rest: 'そのほかのページ',
	photos: 'ここは、みんなの写真を飾る場所だよ。まだ写真を送れないから、掲示板は空っぽなんだ。',
	merchants: {
		currencies: '支払うもの',
		all: '商人',
		offers: (n) => `${n}点`,
		sells: '取扱品',
		takers: '使えるお店',
		others: 'そのほか',
		nameless: '商人は未確認',
		same: (n) => `ゲームデータには、取扱品がまったく同じ店が${n}件あります。`,
		entries: 'ゲームデータでは、同じ品が同じ値段で何度か並んでいることがあります。違いの記載がないため、ここでは1つにまとめています。',
		oneOf: (n) => `${n}種類のどれか`,
		and: '・',
		toPerson: '親密度・ギフト'
	},
	guild: {
		beacon: 'ビーコン',
		charge: 'チャージ',
		points: 'エネルギーのポイント',
		pointsNote: 'ポイントはレベルごとの値で、累計ではありません。何が1ポイントになるかは、ゲームデータに記載がありません。',
		states: 'ビーコンの表示と意味',
		at: (from, to) => (from === to ? `チャージ ${from}` : `チャージ ${from}~${to}`),
		statesNote: 'ゲームでは、チャージの量とその日の貢献量によって、このうちのどれかが表示されます。今どれが表示されているかは、このサイトからは見えません。',
		allStates: 'すべての文章(一覧ごと)',
		beaconGifts: 'ビーコンに捧げるもの',
		friends: '住人や精霊に贈るもの',
		friendsNote: '誰が何を好きかは、それぞれのもの・住人のページにあります。',
		players: 'ほかのプレイヤーに贈るもの',
		others: 'そのほか',
		friendFrom: (level) => `フレンドレベル${level}以上`,
		counts: (points) => `+${points}ポイント`,
		may: 'この役職でできること'
	}
};
