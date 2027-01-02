import type { Locale } from './contracts/locales.ts';

/** Where rights holders can write. The one address of the site that is meant for the public. */
export const CONTACT = 'support@crosslandsgrove.com';

/** Where the page about rights is. */
export const rightsPath = (locale: Locale) => `/${locale}/rights`;
/** What a link to it says in each language. The page itself is in English where the interface is not translated yet. */
export const RIGHTS_NAME: Record<Locale, string> = {
	ja: '権利と連絡先',
	en: 'Rights and contact',
	de: 'Rechte und Kontakt',
	es: 'Derechos y contacto',
	'es-ES': 'Derechos y contacto',
	fr: 'Droits et contact',
	it: 'Diritti e contatti',
	ko: '권리 및 문의',
	pl: 'Prawa i kontakt',
	'pt-BR': 'Direitos e contato',
	tr: 'Haklar ve iletişim',
	'zh-Hans': '权利与联系方式',
	'zh-Hant': '權利與聯絡方式'
};

/** The page about rights. Our own words: none of them comes from the game or from its makers. */
export const rightsEn = {
	title: RIGHTS_NAME.en,
	ownWords: "This text is by Crosslanders' Space. It is not a statement of the makers of the game.",
	parts: [
		{
			title: 'An unofficial site',
			text: [
				"Crosslanders' Space is made by fans of Spirit Crossing. It is not affiliated with Spry Fox, not endorsed or sponsored by it, and does not speak for it."
			]
		},
		{
			title: 'Who owns the game',
			text: [
				'Spirit Crossing, its names, characters, texts, pictures and music belong to Spry Fox and other rights holders. This site claims no right to them.',
				'Their use here has not been licensed or approved by the rights holders. That something stands on this site gives nobody permission to use it elsewhere.'
			]
		},
		{
			title: 'What this site shows of the game',
			text: [
				'Facts, names and texts of the game are shown so that players can look things up, read the story again and plan what they make. Explanations and guides are written for this site.',
				'The site does not offer files of the game, its music or its models for download.'
			]
		}
	],
	contactTitle: 'For rights holders',
	contact: 'If you hold rights to something shown here and object to it, please write to this address:',
	helpful: 'This helps us to find it quickly:',
	include: ['the address of the page, or the name of what is shown', 'what your right is, or for whom you write', 'what you ask for: a correction, a notice or the removal'],
	handledTitle: 'How an objection is handled',
	handled: [
		'We read every objection and answer it.',
		'Where a specific objection or request for removal applies, we act on it. What is withdrawn is also taken out of the lists and the search of this site.',
		'If we need to know more, we ask at the address that you wrote from.'
	]
};

export const rightsJa: typeof rightsEn = {
	title: RIGHTS_NAME.ja,
	ownWords: 'この文章は、クロスランダーズスペースが書いたものです。ゲームの制作者による発表ではありません。',
	parts: [
		{
			title: '非公式のサイトです',
			text: [
				'クロスランダーズスペースは、Spirit Crossingのファンが作っているサイトです。Spry Foxとの提携関係はなく、公認や協賛も受けていません。Spry Foxを代表して発言するものでもありません。'
			]
		},
		{
			title: 'ゲームの権利者',
			text: [
				'Spirit Crossingと、その名称・キャラクター・文章・画像・音楽などの権利は、Spry Foxとその他の権利者にあります。このサイトは、これらの権利を主張しません。',
				'このサイトでの使用について、権利者からの許諾や承認は受けていません。このサイトに掲載されていることは、ほかの場所での使用を認めるものではありません。'
			]
		},
		{
			title: 'このサイトで示すもの',
			text: [
				'ゲームの情報・名称・文章は、プレイヤーが調べものをしたり、物語を読み返したり、創作の計画を立てたりできるように示しています。解説とガイドは、このサイトのために書いたものです。',
				'ゲームのファイル、音楽、3Dモデルのダウンロードは提供しません。'
			]
		}
	],
	contactTitle: '権利者の方へ',
	contact: 'このサイトの掲載内容について権利をお持ちで、異議がある場合は、次のアドレスへご連絡ください。',
	helpful: '次の内容があると、早く確認できます。',
	include: ['ページのアドレス、または掲載されているものの名称', 'お持ちの権利、またはどなたの代理であるか', 'ご希望の対応(訂正、表示の追加、削除など)'],
	handledTitle: '異議への対応',
	handled: [
		'いただいた異議はすべて確認し、返信します。',
		'具体的な異議や削除の要請には対応します。掲載を取りやめたものは、このサイトの一覧と検索からも外します。',
		'確認したいことがある場合は、ご連絡に使われたアドレスへお尋ねします。'
	]
};
