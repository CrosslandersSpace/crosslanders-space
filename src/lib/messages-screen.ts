import type { Gathering, ItemKind } from './contracts/web.ts';
import { statesEn } from './messages-states.ts';

/** Words of the screens of the game form: panels, tabs, and the one place for what is not known. */
export const aboutEn = {
	title: 'About the information on this page',
	/** Beside a value that is not proven. The reason stands at the end of the page. */
	perhaps: 'probably',
	/** Beside a value of which there are two. */
	differs: 'sources differ',
	/** What our own words are. */
	/** Of a value that no file states, and that nobody saw in the game. */
	works: `This was ${statesEn.program}. It was not checked in the game.`
};
export const aboutJa: typeof aboutEn = {
	title: 'このページの情報について',
	perhaps: 'たぶん',
	differs: '食い違いあり',
	works: 'ゲームの仕組みから読み取った内容です。ゲーム内では確かめていません。'
};

export const screenEn = {
	list: 'Choose an item',
	thing: 'How it looks',
	facts: 'About the item',
	/** One step back, to the list. */
	toList: 'List',
	tabs: { label: 'More about it', get: 'Get it', use: 'Use it', place: 'Decorate', wear: 'Wear it', about: 'Details' },
	/** Of clothes there is no placing, and of materials neither. */
	/** Between the first and the last of several in a row. */
	upTo: ' – ',
	noWay: 'How to get it is not known yet.',
	noUse: 'What it is for is not known yet.',
	/** Only the kind of a way is known. */
	onlyKind: (ways: string) => `${ways} – where exactly is not known yet`,
	/** It is in a list of rewards, and what gives them is not known. "Reward" would sound like more. */
	whereOpen: 'Where to get it is not known yet.',
	/** The record has what it takes to make it, and names no recipe and nothing that opens one. */
	madeOpen: 'You make it yourself. How you learn to make it is not known yet.',
	/** What one does for it, in the words of the tasks of the game. */
	gathering: {
		fish: 'Catch it with a fishing rod, at the pier for example',
		catch: 'Throw a bell to catch it',
		dig: 'Dig it up',
		mine: 'Mine it from rocks',
		bramble: 'Harvest it from brambles',
		shear: 'Shear it from animals',
		scrub: 'Scrub ruins for it',
		chop: 'Chop stumps for it',
		tree: 'Harvest it from trees',
		pick: 'Pick it from plants',
		gather: 'Harvest it'
	} satisfies Record<Gathering, string> as Record<Gathering, string>,
	kinds: 'What kind',
	narrow: 'Filter',
	/** Between two ways of which one is enough. */
	or: 'or',
	/** A kind of thing, and what it has to be too. */
	that: (kind: string, also: string) => `${kind} (${also})`,
	limit: { holding_limit: (n: number) => `You can hold up to ${n} of it.`, one_stack: (n: number) => `Up to ${n} of it fit in one slot.` },
	dyeable: 'Can be dyed',
	/** Another thing with the same name. */
	other: (n: number) => `No. ${n} of this name`,
	twins: (n: number) => (n === 1 ? 'One more has the same name' : `${n} more have the same name`),
	series: 'Belongs to',
	/** Above the pictures of the others of its set. */
	sameSet: 'From the same set',
	/** Of a dye. */
	takers: 'What you can dye with it',
	seeAll: (n: number) => `See all ${n}`,
	aboutList: 'About this list',
	board: 'Plan with it',
	cardBack: 'Back',
		manyQuests: (n: number) => `${n} quests`,
		andOthers: 'and others',
	cardClose: 'Close',
	cardWhole: 'See all about it',
	/** Opens the dyes beside the model. */
	dye: 'Dye it',
	dyeFind: 'Find a dye',
	/** Of dyes that fit: none has the letters that were typed. */
	dyeNone: 'No dye with this name fits here.',
	/** Anything of a group will do. */
	anyOf: (group: string) => `Any of these will do: ${group}`
};
export const screenJa: typeof screenEn = {
	list: 'アイテムを選ぶ',
	thing: '見た目',
	facts: 'このアイテムについて',
	toList: '一覧',
	tabs: { label: 'もっと見る', get: '手に入れる', use: '使いみち', place: '飾る', wear: '着る', about: 'くわしく' },
	upTo: '〜',
	noWay: '入手方法はまだわかっていません。',
	noUse: '使いみちはまだわかっていません。',
	onlyKind: (ways) => `${ways}（くわしい場所はまだわかっていません）`,
	whereOpen: 'くわしい場所はまだわかっていません。',
	madeOpen: '自分で作ります。どうすれば作れるようになるかは、まだわかっていません。',
	gathering: {
		fish: '釣り桟橋などで釣る',
		catch: 'ベルを投げて捕まえる',
		dig: '掘り起こす',
		mine: '岩から掘り出す',
		bramble: 'トゲのあるつるから採る',
		shear: '動物の毛を刈って集める',
		scrub: '遺跡をこすって集める',
		chop: '切り株を割って集める',
		tree: '木から採る',
		pick: '株から摘む',
		gather: '採る'
	},
	kinds: '種類',
	narrow: 'しぼりこむ',
	or: 'または',
	that: (kind, also) => `${kind}(${also})`,
	limit: { holding_limit: (n) => `持てるのは合わせて${n}個までです。`, one_stack: (n) => `1つの枠に${n}個まで入ります。` },
	dyeable: '染色できる',
	other: (n) => `同じ名前の${n}つ目`,
	twins: (n) => `同じ名前のものがほかに${n}つあります`,
	series: '仲間',
	sameSet: '同じセットのもの',
	takers: 'これで染められるもの',
	seeAll: (n) => `${n}点すべて見る`,
	aboutList: 'この一覧について',
	board: 'これで計画する',
	cardBack: '戻る',
		manyQuests: (n) => `${n}件のクエスト`,
		andOthers: 'など',
	cardClose: '閉じる',
	cardWhole: 'もっと見る',
	dye: '染める',
	dyeFind: '染料をさがす',
	dyeNone: 'この名前で使える染料はありません。',
	anyOf: (group) => `どれでもよい: ${group}`
};
/** Things that one puts somewhere, and things that one wears: the third tab has their word. */
export const PLACED: readonly ItemKind[] = ['furniture', 'building', 'dye'];
export const WORN: readonly ItemKind[] = ['clothes'];
