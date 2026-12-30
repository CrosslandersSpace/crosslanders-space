
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Interface texts about landmarks, tournaments, tutorials and announcements. Our own words. */
export const guidanceEn = {
	/** What a record without a name is called. */
	tutorial: (id: string) => `Tutorial ${id}`,
	/** `begin`: of its first text. */
	tutorialNamed: (begin: string, id: string) => `“${begin}” – Tutorial ${id}`,
	announcement: (id: string) => `Announcement ${id}`,
	notRead: (titles: string) => `Not confirmed: ${titles}.`,
	/** Above what is still missing on a page. */
	open: 'Still open',
	all: { landmark: 'All landmarks', tournament: 'All tournaments', tutorial: 'All tutorials', announcement: 'All announcements' },
	/** `[button]` is written by the import, in the language of the text. */
	button:
		'[button] stands for a button. Which one depends on your device and settings.',
	/** These stand in the middle of a sentence. */
	location: 'the location',
	discovery: 'how it is discovered',
	facilities: 'its facilities',
	landmarks: 'Where these places are and what is there is not confirmed.',
	tournaments:
		'Whether and when one is held is not confirmed.',
	number: (id: string) => `No. ${id}`,
	sameTitle: 'Tournaments with the same title',
	sameTitleCount: (n: number) => `${n} more with this title. Different here:`,
	differs: { description: 'description', entry: 'entry', rewards: 'rewards' },
	differsIn: 'differs in:',
	noDifference: 'no difference was found',
	entry: 'What is handed in',
	/** Above what the client compares before a thing can be handed in. */
	checks: 'To hand something in:',
	checkStart: (length: string) => `You got it after the start of the tournament, ${length} before the end.`,
	checkBetter: {
		lower: 'It is better than what you handed in before. Lower is better.',
		higher: 'It is better than what you handed in before. Higher is better.'
	},
	length: (seconds: number) =>
		seconds % 3600 === 0 ? plural(seconds / 3600, 'hour') : seconds % 60 === 0 ? plural(seconds / 60, 'minute') : plural(seconds, 'second'),
	checksTitle: 'what can be handed in',
	checksNote: 'Whether there are other conditions is not confirmed.',
	checksNotRead: 'What can be handed in is not confirmed.',
	rewards: 'Rewards by rank',
	places: (n: number) => `Rewards by rank: ${n}`,
	placeKind: {
		rank: (n: number) => `Rank ${n}`,
		top_percent: (n: number) => `Top ${n}%`
	},
	placesInferred: 'Whether it is a rank or a share of the players is inferred.',
	rewardsNotFound: 'The rewards of this rank were not found.',
	schedule: 'when it takes place',
	limits: 'its limits',
	playerRequirements: 'what a player needs to take part',
	tutorials:
		'The texts of the tutorials, by step and device. The device is inferred.',
	untitled: 'They have no titles. In quotation marks: how each begins.',
	texts: 'Texts',
	step: (n: number) => `Step ${n}`,
	message: (n: number) => `Text ${n}`,
	input: { default: 'For all', gamepad: 'Controller', keyboard: 'Keyboard and mouse', touch: 'Touch screen' },
	hint: 'Hint',
	conditions: 'When it is shown',
	conditionsRead: {
		tests_read:
			'Whether you see it now depends on the game.',
		tests_partly_read:
			'When it is shown is not confirmed.'
	},
	playerGroup: 'which players it is for',
	feature: 'what it explains',
	announcements:
		'Texts from the game, not the news of the official site. When and where they are shown is not confirmed.',
	/** Of one announcement. */
	numberNotRead: 'For which region or time it is, is not confirmed.',
	buttonText: 'Text on the button',
	noText: 'There is a text, but it cannot be shown.'
};
export type GuidanceMessages = typeof guidanceEn;

export const guidanceJa: GuidanceMessages = {
	tutorial: (id) => `チュートリアル ${id}`,
	tutorialNamed: (begin, id) => `「${begin}」 – チュートリアル ${id}`,
	announcement: (id) => `告知 ${id}`,
	notRead: (titles) => `未確認の項目: ${titles}`,
	open: '分かっていないこと',
	all: { landmark: 'ランドマークの一覧', tournament: '大会の一覧', tutorial: 'チュートリアルの一覧', announcement: '告知の一覧' },
	button:
		'[ボタン]は、機器と設定に合わせたボタンの代わりです。',
	location: '場所',
	discovery: '発見の方法',
	facilities: '施設',
	landmarks: 'これらの場所の位置と施設は未確認です。',
	tournaments:
		'開催の有無と時期は未確認です。',
	number: (id) => `番号 ${id}`,
	sameTitle: '同じ名称の大会',
	sameTitleCount: (n) => `同じ名称の大会がほかに${n}件あります。違い:`,
	differs: { description: '説明', entry: '提出物', rewards: '報酬' },
	differsIn: '違い:',
	noDifference: '違いは見つかっていません',
	entry: '提出するもの',
	checks: '提出できるもの:',
	checkStart: (length) => `大会の開始(終了の${length}前)より後に入手したもの。`,
	checkBetter: {
		lower: 'すでに提出したものより良いもの。小さいほど良い。',
		higher: 'すでに提出したものより良いもの。大きいほど良い。'
	},
	length: (seconds) => (seconds % 3600 === 0 ? `${seconds / 3600}時間` : seconds % 60 === 0 ? `${seconds / 60}分` : `${seconds}秒`),
	checksTitle: '提出できるもの',
	checksNote: 'ほかに条件があるかどうかは未確認です。',
	checksNotRead: '提出できるものは未確認です。',
	rewards: '順位ごとの報酬',
	places: (n) => `順位による報酬の区分: ${n}`,
	placeKind: { rank: (n) => `${n}位`, top_percent: (n) => `上位${n}%` },
	placesInferred: '順位と、参加者に対する割合のどちらかは推定です。',
	rewardsNotFound: 'この順位の報酬は見つかっていません。',
	schedule: '開催時期',
	limits: '制限',
	playerRequirements: '参加に必要な条件',
	tutorials:
		'チュートリアルの文章を、手順と操作方法ごとに示します。操作方法は推定です。',
	untitled: '題名はありません。「」内は、それぞれの冒頭です。',
	texts: '文章',
	step: (n) => `手順${n}`,
	message: (n) => `文章${n}`,
	input: { default: '共通', gamepad: 'コントローラー', keyboard: 'キーボードとマウス', touch: 'タッチ操作' },
	hint: 'ヒント',
	conditions: '表示される条件',
	conditionsRead: {
		tests_read:
			'表示されるかどうかは、ゲームの状況によります。',
		tests_partly_read:
			'いつ表示されるかは未確認です。'
	},
	playerGroup: '対象のプレイヤー',
	feature: '説明している内容',
	announcements:
		'ゲーム内の文章で、公式サイトの最新のお知らせではありません。表示される時期と地域は未確認です。',
	numberNotRead: '対象の地域や期間は未確認です。',
	buttonText: 'ボタンの文字',
	noText: '文章はありますが、表示できません。'
};
