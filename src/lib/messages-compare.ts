/** Words of two or three things beside each other. None of them says that one is better. */
export const compareEn = {
	title: 'Side by side',
	/** On a tile. */
	mark: (name: string) => `Compare: ${name}`,
	go: (n: string) => `Compare ${n}`,
	clear: 'Stop comparing',
	full: 'Three at most.',
	one: 'Choose one more.',
	remove: (name: string) => `Take out: ${name}`,
	rows: { price: 'Price', way: 'How to get it', cells: 'Room it takes, in cells (depth × width)', surface: 'Where it goes', colour: 'Colours' },
	/** Said to who listens; others see it paler. */
	same: 'the same for all',
	/** The record has nothing about it. That is no "no". */
	nothing: 'Not confirmed',
	ground: 'The ground they take, from above',
	size: (depth: number, width: number) => `${depth} × ${width}`,
	high: (height: number) => `${height} high`
};
export const compareJa: typeof compareEn = {
	title: 'くらべる',
	mark: (name) => `くらべる: ${name}`,
	go: (n) => `${n}つをくらべる`,
	clear: 'くらべるのをやめる',
	full: '一度に3つまでです。',
	one: 'もう1つ選んでください。',
	remove: (name) => `外す: ${name}`,
	rows: { price: '値段', way: '入手方法', cells: '大きさ（奥行×幅、マス）', surface: '置ける場所', colour: '色' },
	same: 'どれも同じ',
	nothing: '未確認',
	ground: '床に置いた広さ（上から見た図）',
	size: (depth, width) => `${depth}×${width}`,
	high: (height) => `高さ${height}`
};
