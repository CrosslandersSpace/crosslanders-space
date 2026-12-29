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
		more: 'Ask something else',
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
		nothing: 'I know no answer about that yet. Other words may help, or a topic.'
	},
	quest: {
		/** Who speaks if the game names nobody. */
		nobody: 'Quest',
		nothing: 'The game has no words of its own about this quest. Here is what there is to do.',
		little: 'I have little to tell about this quest yet.',
		unknown: 'What the game says about this quest is not known yet.',
		about: (name: string) => `Who is ${name}?`,
		tabs: { todo: 'To do', get: 'What you get', links: 'Before and after' }
	},
	start: {
		next: 'What do I do next?',
		done: 'Done! What next?',
		before: 'One step back',
		path: 'The whole path',
		pathHi: 'This is the path of the first quests. How far have you come?',
		quest: 'All about this quest',
		end: 'That was the path of the guidance. Now the main quests show you the way.',
		none: 'I have no path to show yet. Ask me something else.',
		places: 'About the place where I am',
		placesHi: 'Where are you now?',
		open: 'How can I do more?',
		openHi: 'These quests and levels open something new.',
		besideHi: 'These belong to the first quests as well, beside the path.',
		waitingHi: 'With these quests the game speaks of another day.',
		lists: 'Look it up myself',
		listsHi: 'Here are my signs. Where do you want to go?',
		day: 'on the next day',
		step: (n: number, all: number) => `Step ${n} of ${all}`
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
		more: 'ほかのことを聞く',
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
		nothing: 'その答えは、まだありません。別の言葉か、話題からさがしてみてください。'
	},
	quest: {
		nobody: 'クエスト',
		nothing: 'このクエストには、ゲーム内の説明文がありません。やることをまとめました。',
		little: 'このクエストについて、お話しできることはまだ少ないのです。',
		unknown: 'このクエストの説明文は、まだわかっていません。',
		about: (name) => `${name}について`,
		tabs: { todo: 'やること', get: 'もらえる物', links: 'つながり' }
	},
	start: {
		next: '次は何をする？',
		done: 'できた！ 次は？',
		before: 'ひとつ前',
		path: '道の全体',
		pathHi: 'これが、はじめのクエストの道すじです。どこまで進みましたか？',
		quest: 'このクエストをくわしく',
		end: '案内の道は、ここまでです。この先は、メインクエストが道しるべになります。',
		none: 'お見せできる道すじは、まだありません。ほかのことを聞いてください。',
		places: '今いる場所のことを聞く',
		placesHi: '今、どこにいますか？',
		open: 'できることを増やすには？',
		openHi: 'こちらのクエストやレベルで、新しいことができるようになります。',
		besideHi: 'こちらも、はじめのクエストです。案内の道からは外れています。',
		waitingHi: 'こちらのクエストでは、ゲームの文に別の日の話が出てきます。',
		lists: '自分でさがす',
		listsHi: '案内板はこちらです。どこへ行きますか？',
		day: '日付が変わったら',
		step: (n, all) => `${all}のうち${n}番目`
	}
};
