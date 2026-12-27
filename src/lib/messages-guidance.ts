import { statesEn, statesJa } from './messages-states.ts';

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Interface texts about landmarks, tournaments, tutorials and announcements. Our own words. */
export const guidanceEn = {
	/** What a record without a name is called. */
	tutorial: (id: string) => `Tutorial ${id}`,
	/** `begin`: of its first text. */
	tutorialNamed: (begin: string, id: string) => `“${begin}” – Tutorial ${id}`,
	announcement: (id: string) => `Announcement ${id}`,
	notRead: (titles: string) => `Not read from the game files yet: ${titles}. ${statesEn.notNone}`,
	/** Above what is still missing on a page. */
	open: 'Still open',
	all: { landmark: 'All landmarks', tournament: 'All tournaments', tutorial: 'All tutorials', announcement: 'All announcements' },
	/** `[button]` is written by the import, in the language of the text. */
	button:
		'A word in square brackets such as [button] stands for a symbol that the game shows. Which button it is depends on the device and the settings, and is not stated here.',
	/** These stand in the middle of a sentence. */
	location: 'the location',
	discovery: 'how it is discovered',
	facilities: 'its facilities',
	landmarks: 'Only the names are known. Location, discovery and facilities of these places were not read yet.',
	tournaments:
		'These are tournaments that the game knows. Whether and when one is held was not read. This site has no rankings.',
	number: (id: string) => `Number ${id} on this site`,
	sameTitle: 'Tournaments with the same title',
	sameTitleCount: (n: number) => `${n} more with this title. This one differs in:`,
	differs: { description: 'description', entry: 'entry', rewards: 'rewards' },
	differsIn: 'differs in:',
	noDifference: 'nothing that was read tells them apart',
	entry: 'What is handed in',
	/** Above what the client compares before a thing can be handed in. */
	checks: 'What the game client checks before it offers something to hand in:',
	checkStart: (length: string) => `It was obtained after the start of the tournament. The start is ${length} before the end.`,
	checkBetter: {
		lower: 'It is better than what the player has already handed in. The lower value is the better one.',
		higher: 'It is better than what the player has already handed in. The higher value is the better one.'
	},
	length: (seconds: number) =>
		seconds % 3600 === 0 ? plural(seconds / 3600, 'hour') : seconds % 60 === 0 ? plural(seconds / 60, 'minute') : plural(seconds, 'second'),
	checksTitle: 'what the game client checks before something can be handed in',
	checksNote: 'These are checks of the client and not rules of the server. There may be others that were not read.',
	checksNotRead: `What the game client checks before something can be handed in was not read. ${statesEn.notNone}`,
	rewards: 'Rewards by rank',
	places: (n: number) => `Different rewards by rank: ${n}`,
	placeKind: {
		rank: (n: number) => `Rank ${n}`,
		top_percent: (n: number) => `Top ${n}%`
	},
	placesInferred: 'Whether a number is a rank or a share of the participants was inferred.',
	rewardsNotFound: 'The rewards of this rank were not found.',
	schedule: 'when it takes place',
	limits: 'its limits',
	playerRequirements: 'what a player needs to take part',
	tutorials:
		'Texts of the tutorials, by step and by what the game is played with. For which of these a text is was inferred.',
	untitled: 'The tutorials have no titles here. The words in quotation marks are the beginning of the first text of each. The numbers are those of this site.',
	texts: 'Texts',
	step: (n: number) => `Step ${n}`,
	message: (n: number) => `Text ${n}`,
	input: { default: 'For all', gamepad: 'Controller', keyboard: 'Keyboard and mouse', touch: 'Touch screen' },
	hint: 'Hint',
	conditions: 'When it is shown',
	conditionsRead: {
		tests_read:
			'All conditions that the game client tests for this tutorial have been read. They are not listed here, and they do not say whether a player sees the tutorial now.',
		tests_partly_read:
			'Only a part of the conditions that the game client tests for this tutorial has been read. When it is shown is therefore not confirmed.'
	},
	playerGroup: 'which players it is for',
	feature: 'which function of the game it explains',
	announcements:
		'Texts that are stored in the game. They are not the current announcements of the official site. The game files do not state the region or whether one of them is shown now. The period is not confirmed.',
	/** Of one announcement. */
	numberNotRead: 'A number of this announcement has not been interpreted. Whether it stands for a region or a period is not confirmed.',
	buttonText: 'Text on the button',
	noText: 'There is a text, but it cannot be shown.'
};
export type GuidanceMessages = typeof guidanceEn;

export const guidanceJa: GuidanceMessages = {
	tutorial: (id) => `チュートリアル ${id}`,
	tutorialNamed: (begin, id) => `「${begin}」 – チュートリアル ${id}`,
	announcement: (id) => `告知 ${id}`,
	notRead: (titles) => `ゲームデータからまだ読み取っていない項目: ${titles}。${statesJa.notNone}`,
	open: '分かっていないこと',
	all: { landmark: 'ランドマークの一覧', tournament: '大会の一覧', tutorial: 'チュートリアルの一覧', announcement: '告知の一覧' },
	button:
		'[ボタン]のような角括弧の語は、ゲームが表示する記号の代わりです。どのボタンになるかは機器と設定によって変わるため、ここには記載していません。',
	location: '場所',
	discovery: '発見の方法',
	facilities: '施設',
	landmarks: '分かっているのは名称だけです。場所・発見の方法・施設はまだ読み取っていません。',
	tournaments:
		'ゲームに登録されている大会です。開催の有無と時期は読み取っていません。このサイトに順位表はありません。',
	number: (id) => `このサイトでの番号: ${id}`,
	sameTitle: '同じ名称の大会',
	sameTitleCount: (n) => `同じ名称の大会がほかに${n}件あります。この大会との違い:`,
	differs: { description: '説明', entry: '提出物', rewards: '報酬' },
	differsIn: '違い:',
	noDifference: '読み取った範囲では違いがありません',
	entry: '提出するもの',
	checks: '提出できるものとして示す前にゲームのクライアントが調べること:',
	checkStart: (length) => `大会の開始より後に入手したものであること。開始は終了の${length}前です。`,
	checkBetter: {
		lower: 'プレイヤーがすでに提出したものより良いこと。値が小さいほうを良いものとして扱います。',
		higher: 'プレイヤーがすでに提出したものより良いこと。値が大きいほうを良いものとして扱います。'
	},
	length: (seconds) => (seconds % 3600 === 0 ? `${seconds / 3600}時間` : seconds % 60 === 0 ? `${seconds / 60}分` : `${seconds}秒`),
	checksTitle: '提出の前にゲームのクライアントが調べること',
	checksNote: 'クライアントが行う確認であり、サーバーの規則ではありません。ほかに読み取っていない確認がある可能性があります。',
	checksNotRead: `提出の前にゲームのクライアントが調べることは読み取っていません。${statesJa.notNone}`,
	rewards: '順位ごとの報酬',
	places: (n) => `順位による報酬の区分: ${n}`,
	placeKind: { rank: (n) => `${n}位`, top_percent: (n) => `上位${n}%` },
	placesInferred: '数値が順位と参加者に対する割合のどちらを表すかは推定です。',
	rewardsNotFound: 'この順位の報酬は見つかっていません。',
	schedule: '開催時期',
	limits: '制限',
	playerRequirements: '参加に必要な条件',
	tutorials:
		'チュートリアルの文章を、手順と操作方法ごとに示します。どの操作方法向けかは推定です。',
	untitled: 'ここではチュートリアルに題名がありません。「」内は、それぞれの最初の文章の冒頭です。番号はこのサイトのものです。',
	texts: '文章',
	step: (n) => `手順${n}`,
	message: (n) => `文章${n}`,
	input: { default: '共通', gamepad: 'コントローラー', keyboard: 'キーボードとマウス', touch: 'タッチ操作' },
	hint: 'ヒント',
	conditions: '表示される条件',
	conditionsRead: {
		tests_read:
			'このチュートリアルについてゲームのクライアントが調べる条件は、すべて読み取っています。ここには掲載していません。現在プレイヤーに表示されるかどうかを示すものでもありません。',
		tests_partly_read:
			'このチュートリアルについてゲームのクライアントが調べる条件は、一部だけを読み取っています。そのため、いつ表示されるかは未確認です。'
	},
	playerGroup: '対象のプレイヤー',
	feature: '説明している機能',
	announcements:
		'ゲーム内に保存されている文面です。公式サイトの現在の告知ではありません。地域と、現在表示されているかどうかは、ゲームデータに記載がありません。期間は未確認です。',
	numberNotRead: 'この告知には、解釈できていない数値があります。地域や期間を表すかどうかは未確認です。',
	buttonText: 'ボタンの文字',
	noText: '文章はありますが、表示できません。'
};
