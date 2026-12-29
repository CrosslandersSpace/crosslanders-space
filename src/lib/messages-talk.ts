/** Interface texts of a talk with a resident. What a resident says beside the articles and the data is ours as well. */
export const talkEn = {
	next: 'Go on',
	before: 'Before',
	back: 'Back',
	plaza: 'To the plaza',
	choices: 'What do you want to ask?',
	/** Once, in the fold. */
	own: 'What the residents say here was written by this site, from the texts and data of the game. Only what stands behind a line and is marked so are words of the game.',
	quote: 'Words of the game',
	maybe: 'perhaps',
	world: {
		ways: 'Where do I find …?',
		waysHi: 'Where shall I take you?',
		deeper: 'Tell me more',
		story: 'Read the story again',
		spoilers: 'spoilers',
		mainHi: 'The main story, then? Titles and dialogue tell what happens. Open only as far as you have played.',
		chaptersHi: 'Which quest do you want to read again?',
		peopleHi: 'Who would you like to hear about?',
		spiritsHi: 'These are the spirits I can tell you about.',
		spirits: (n: number) => `Spirits (${n})`,
		nobody: (name: string) => `${name}, you mean? I have no introduction yet.`,
		quests: (n: number) => (n === 1 ? '1 quest' : `${n} quests`)
	},
	questions: {
		more: 'Other topics',
		topicHi: (topic: string) => `${topic}, then. What would you like to know?`,
		playersHi: 'Players cannot ask each other here yet. When that opens, their words will stand apart from ours.',
		search: 'Search the questions',
		find: 'Search',
		found: (n: number) => (n === 1 ? 'I know one answer about that.' : `I know ${n} answers about that.`),
		nothing: 'I know no answer about that yet. Other words may help, or a topic.',
		ours: 'Answer of this site',
		/** A small part on the page of a thing. */
		title: 'Questions',
		about: 'Questions about this',
		aboutFound: (n: number) => (n === 1 ? 'This site has one answer about it.' : `This site has ${n} answers about it.`),
		aboutNone: 'There is no answer about it yet. Other words may help, or a topic. Questions from players will come later.',
		hintFirst: 'Stuck? First try the Quest Hint of the game: buy it at a vending machine, pin this quest, and use it.'
	},
	quest: {
		/** Who speaks if the game names nobody. */
		nobody: 'Quest',
		nothing: 'The game has no words of its own about this quest. Here is what there is to do.',
		little: 'I have little to tell about this quest yet.',
		unknown: 'What the game says about this quest is not confirmed.',
		about: (name: string) => `Who is ${name}?`,
		tabs: { todo: 'To do', get: 'What you get', links: 'Before and after' }
	},
	start: {
		lists: 'Look it up myself',
		listsHi: 'Here are my signs. Where do you want to go?'
	}
};
export const talkJa: typeof talkEn = {
	next: 'つづき',
	before: '前へ',
	back: 'もどる',
	plaza: '広場へ',
	choices: '何を聞きますか？',
	own: '住人の言葉は、ゲームの文章とデータをもとに、このサイトが書いたものです。線の後ろにあり「ゲームの文章」と書かれている部分だけが、ゲームの言葉です。',
	quote: 'ゲームの文章',
	maybe: 'たぶん',
	world: {
		ways: 'どこに何がありますか？',
		waysHi: 'どちらへご案内しましょう？',
		deeper: 'もっと詳しく',
		story: '物語を読み返したい',
		spoilers: 'ネタバレあり',
		mainHi: 'メインの物語ですね。題名と会話で、先の展開が分かってしまいます。遊んだ所まで開いてくださいね。',
		chaptersHi: 'どのクエストを読み返しますか？',
		peopleHi: '誰のことを聞きたいですか？',
		spiritsHi: 'わたしがお話しできる精霊たちです。',
		spirits: (n) => `精霊 (${n})`,
		nobody: (name) => `${name}のことですね。くわしい紹介は、まだありません。`,
		quests: (n) => `クエスト${n}件`
	},
	questions: {
		more: 'ほかの話題',
		topicHi: (topic) => `「${topic}」ですね。何を知りたいですか？`,
		playersHi: 'プレイヤー同士の質問と回答は、まだ開いていません。開いたら、わたしたちの答えとは分けて並べますね。',
		search: '質問をさがす',
		find: 'さがす',
		found: (n) => `それなら、答えが${n}つありますよ。`,
		nothing: 'その答えは、まだありません。別の言葉か、話題からさがしてみてください。',
		ours: 'このサイトの答え',
		title: '質問',
		about: 'これについての質問',
		aboutFound: (n) => `これについて、このサイトの答えが${n}つあります。`,
		aboutNone: 'これについての答えは、まだありません。別の言葉か、話題からさがしてみてください。プレイヤー同士の質問は、あとで始まります。',
		hintFirst: '迷ったら、まずゲーム内の「クエストのヒント」を。自販機で買い、このクエストをピン留めして使います。'
	},
	quest: {
		nobody: 'クエスト',
		nothing: 'このクエストには、ゲーム内の説明文がありません。やることをまとめました。',
		little: 'このクエストについて、お話しできることはまだ少ないのです。',
		unknown: 'このクエストの説明文は未確認です。',
		about: (name) => `${name}について`,
		tabs: { todo: 'やること', get: 'もらえる物', links: 'つながり' }
	},
	start: {
		lists: '自分でさがす',
		listsHi: '案内板はこちらです。どこへ行きますか？'
	}
};
