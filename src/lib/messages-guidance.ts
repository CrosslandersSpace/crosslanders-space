/** Interface texts about landmarks, tournaments, tutorials and announcements. Our own words. */
export const guidanceEn = {
	/** What a record without a name is called. */
	tutorial: (id: string) => `Tutorial ${id}`,
	announcement: (id: string) => `Announcement ${id}`,
	notRead: 'Not read from the game files yet. This does not mean that there is none.',
	/** `[button]` is written by the import, in the language of the text. */
	button:
		'A word in square brackets such as [button] stands for a symbol that the game shows. Which button it is depends on the device and the settings, and is not stated here.',
	location: 'Location',
	discovery: 'How it is discovered',
	facilities: 'Facilities',
	landmarks: 'Only the names are known. Location, discovery and facilities of these places were not read.',
	tournaments:
		'These are the definitions in the game files, not tournaments that are being held. When they take place was not read. This site has no rankings.',
	number: (id: string) => `Number ${id} on this site`,
	sameTitle: 'Tournaments with the same title',
	sameTitleCount: (n: number) => `${n} more with this title. This one differs in:`,
	differs: { description: 'description', entry: 'entry', rewards: 'rewards' },
	differsIn: 'differs in:',
	noDifference: 'nothing that was read tells them apart',
	entry: 'What is handed in',
	rewards: 'Rewards by place',
	places: (n: number) => `Places with rewards: ${n}`,
	placeKind: {
		rank: (n: number) => `Place ${n}`,
		top_percent: (n: number) => `Best ${n} %`
	},
	placesInferred: 'Whether a number is a place or a share of the participants was inferred.',
	rewardsNotFound: 'The rewards of this place were not found.',
	schedule: 'When it takes place',
	limits: 'Limits',
	playerRequirements: 'What a player needs to take part',
	tutorials:
		'Texts of the tutorials in the game files, by step and kind of input. That a text is for a kind of input was inferred from the name of its key.',
	step: (n: number) => `Step ${n}`,
	message: (n: number) => `Text ${n}`,
	input: { default: 'General', gamepad: 'Controller', keyboard: 'Keyboard and mouse', touch: 'Touch screen' },
	hint: 'Hint',
	conditions: 'When it is shown',
	playerGroup: 'For which players',
	announcements:
		'Texts that are stored in the game. They are not the current announcements of the official site. Whether, where and when one of them is or was shown is not stated.',
	buttonText: 'Text on the button',
	region: 'Region',
	period: 'Period',
	currentlyShown: 'Shown now',
	noText: 'There is a text, but it cannot be shown.'
};
export type GuidanceMessages = typeof guidanceEn;

export const guidanceJa: GuidanceMessages = {
	tutorial: (id) => `チュートリアル ${id}`,
	announcement: (id) => `告知 ${id}`,
	notRead: 'ゲームデータからまだ読み取っていません。「存在しない」という意味ではありません。',
	button:
		'[ボタン]のような角括弧の語は、ゲームが表示する記号の代わりです。どのボタンになるかは機器と設定によって変わるため、ここには記載していません。',
	location: '場所',
	discovery: '発見の方法',
	facilities: '施設',
	landmarks: '分かっているのは名称だけです。場所・発見の方法・施設は読み取っていません。',
	tournaments:
		'ゲームデータにある大会の定義です。開催中の大会ではありません。開催時期は読み取っていません。このサイトに順位表はありません。',
	number: (id) => `このサイトでの番号: ${id}`,
	sameTitle: '同じ名称の大会',
	sameTitleCount: (n) => `同じ名称の大会がほかに${n}件あります。この大会との違い:`,
	differs: { description: '説明', entry: '提出物', rewards: '報酬' },
	differsIn: '違い:',
	noDifference: '読み取った範囲では違いがありません',
	entry: '提出するもの',
	rewards: '順位ごとの報酬',
	places: (n) => `報酬のある順位: ${n}件`,
	placeKind: { rank: (n) => `${n}位`, top_percent: (n) => `上位${n}%` },
	placesInferred: '数値が順位と参加者に対する割合のどちらを表すかは推定です。',
	rewardsNotFound: 'この順位の報酬は見つかっていません。',
	schedule: '開催時期',
	limits: '制限',
	playerRequirements: '参加に必要な条件',
	tutorials:
		'ゲームデータにあるチュートリアルの文章を、段階と入力方法ごとに示します。どの入力方法向けかは、文章のキーの名称からの推定です。',
	step: (n) => `段階${n}`,
	message: (n) => `文章${n}`,
	input: { default: '共通', gamepad: 'コントローラー', keyboard: 'キーボードとマウス', touch: 'タッチ操作' },
	hint: 'ヒント',
	conditions: '表示される条件',
	playerGroup: '対象のプレイヤー',
	announcements:
		'ゲーム内に保存されている文面です。公式サイトの現在の告知ではありません。表示の有無・地域・時期はゲームデータに記載がありません。',
	buttonText: 'ボタンの文字',
	region: '地域',
	period: '期間',
	currentlyShown: '現在の表示',
	noText: '文章はありますが、表示できません。'
};
