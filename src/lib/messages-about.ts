import type { Locale } from './contracts/locales.ts';

/** Where the page about this site is. */
export const aboutPath = (locale: Locale) => `/${locale}/about`;

/** What this site is and for whom. Our own words. What does not work yet is said as a plan. */
export const siteEn = {
	title: "About Crosslanders' Space",
	slogan: 'Where your journey opens wider.',
	idea: 'Get to know Spirit Crossing, create, share. A special Waystation on the internet.',
	parts: [
		{
			title: 'What this is',
			text: [
				"Crosslanders' Space is a place for the game Spirit Crossing. You can look things up, read the story again, look at furniture and clothes in 3D and hear a song before you buy it.",
				'Later, players are to show their work here and answer each other’s questions as well.'
			]
		},
		{
			title: 'For whom',
			text: ['For everybody who plays Spirit Crossing or is curious about it, from the first day on. Nobody needs an account to read here.']
		},
		{
			title: 'Unofficial',
			text: ['Fans make this site. It is not affiliated with Spry Fox, the makers of the game, and does not speak for them.']
		}
	],
	more: 'Who owns what, and where to write to us:'
};
export const siteJa: typeof siteEn = {
	title: 'Crosslanders’ Spaceについて',
	slogan: 'あなたの旅が、もっと広がる場所。',
	idea: 'Spirit Crossingを知り、楽しみ、創り、分かち合う。インターネット上の特別なウェイステーション。',
	parts: [
		{
			title: 'どんな場所？',
			text: [
				'ゲーム「Spirit Crossing」のためのサイトです。わからないことを調べる、物語を読み返す、家具や服を3Dで見る、曲を買う前に聴く、といったことができます。',
				'いずれは、プレイヤーどうしで作品を見せ合ったり、質問に答え合ったりできる場所にする予定です。'
			]
		},
		{
			title: '誰のため？',
			text: ['Spirit Crossingを遊ぶ人、気になっている人みんなのための場所です。始めたばかりの人もどうぞ。読むだけなら登録はいりません。']
		},
		{
			title: '非公式です',
			text: ['ファンが作っているサイトです。ゲームを作っているSpry Foxとは提携しておらず、同社を代弁するものでもありません。']
		}
	],
	more: '権利について、また連絡先は、こちらをご覧ください。'
};
