import type { Locale } from './contracts/locales.ts';
import { capital, statesEn, statesJa } from './messages-states.ts';
import type { FileProblem } from './records/backup.ts';
import type { Field, RecordAxis, RecordType } from './records/model.ts';
import type { RecordProblem } from './records/store.ts';

/*
 * Interface texts of the reader's own records. The script of these pages brings them along too, so nothing
 * else belongs in here than these and the few words for states.
 */
export const recordsEn = {
	title: 'My record',
	/** Before the script runs, and if it never does. */
	off: 'To keep records of your own, this site needs JavaScript and the storage of your browser. Everything else on this page works without them.',
	where: 'Your records are only in this browser on this device. They are not sent to the site. They are lost if the data of this site is cleared in the browser.',
	toBackup: 'All my records, backup and restore',
	axes: { obtained: 'Obtained', owned: 'Owned now', learned: 'Learned', unlocked: 'Unlocked' } satisfies Record<RecordAxis, string>,
	/** Each answer in words that stand alone. */
	yes: { obtained: 'Obtained', owned: 'Owned', learned: 'Learned', unlocked: 'Unlocked', favorite: 'Favourite' } satisfies Record<Field, string>,
	no: { obtained: 'Not obtained', owned: 'Not owned', learned: 'Not learned', unlocked: 'Not unlocked', favorite: 'Not a favourite' } satisfies Record<Field, string>,
	answer: { yes: 'Yes', no: 'No', none: 'Nothing noted' },
	favorite: 'Favourite',
	nothing: 'nothing noted',
	saved: 'Saved on this device.',
	problem: {
		unavailable: 'This browser does not let the site store anything, for example in a private window. Records are not possible here.',
		full: 'Not saved: the storage of the browser is full. What was saved before is unchanged.',
		newer: 'These records were written by a later version of this site. Load the page again. Nothing was changed.',
		meanwhile: 'Not saved: the records were changed in another tab meanwhile. Please look at the comparison again.',
		failed: 'Not saved. What was saved before is unchanged. Load the page again and try once more.'
	} satisfies Record<RecordProblem, string>,
	many: {
		title: 'Mark several items',
		form: 'Mark the selected items',
		select: 'Select',
		selectOne: (name: string) => `Select: ${name}`,
		all: 'Select all shown here',
		none: 'Select none',
		what: 'What to note',
		choose: 'Please choose',
		forget: (axis: string) => `${axis}: nothing noted`,
		apply: 'Note for the selected items',
		count: (n: number) => `${n} selected`,
		nothingSelected: 'Select at least one item.',
		nothingChosen: 'Choose what to note.',
		done: (n: number) => `Saved for ${n} items.`,
		replaced: (n: number) => `${n} of them had another answer before.`,
		undo: 'Take this back',
		undone: 'Taken back.'
	},
	/** After an undo. */
	left: (n: number) => `Changed since and therefore left as they are: ${n}`,
	own: 'My records',
	/** Of the things that the present game data has. `percent`: null if there is no whole to have a share of. */
	share: (axis: string, yes: number, total: number, percent: string | null) => `${axis}: ${yes} of ${total}${percent === null ? '' : ` (${percent})`}`,
	/** The whole is not known. */
	counted: (axis: string, yes: number) => `${axis}: ${yes}`,
	restOf: (no: string, count: number, none: number) => `${no}: ${count}, nothing noted: ${none}`,
	notCounted: (n: number) => `Not counted, because the name is not shown: ${n}`,
	/** Between two sentences. */
	stop: '. ',
	under: (percent: string) => `under ${percent}`,
	open: {
		title: 'Noted as “no”, and nothing noted',
		question: 'Question',
		note: 'How a thing can be obtained, as far as it is known, is on its page. That a thing stands here does not mean that it can be obtained.',
		no: (answer: string) => `Noted by you: ${answer}`,
		none: (axis: string) => `Nothing noted about: ${axis}`,
		noneNote: 'You have not answered this question for these things. The site does not know whether you have them.',
		count: (n: number) => (n === 1 ? '1 thing' : `${n} things`),
		/** Of everything, because nothing is said about their categories. */
		withheld: (n: number) => `In neither list, whatever the category, because the name is not shown on this site: ${n}`,
		withheldHere: (n: number) => `In neither list, because the name is not shown on this site: ${n}`,
		gone: (n: number) => `Noted as “no”, but not in the present game data, or ${statesEn.notShown}: ${n}. You find them among your records.`,
		noNames: 'The names cannot be loaded right now, and without them there is no list of all things. Close this and open it again to try once more.'
	},
	/** The search of the items, narrowed by the reader's own records. */
	narrow: {
		title: 'Narrow by my records',
		note: 'This applies to all pages of the results. Your choice is not sent to the site: the browser keeps it for this tab only.',
		loading: 'All results are being loaded.',
		on: 'The results are narrowed by your records.',
		off: 'All results are shown.',
		failed: 'The results cannot be narrowed right now, so all of them are shown. Choose again to try once more.',
		results: (answers: string[]) => `Narrowed by my records: ${answers.join(' + ')}`,
		count: (n: number, total: number) => `${n} of the ${total} items found`,
		noneNote: '“Nothing noted” means that you have not answered the question. The site does not know whether you have these items.'
	},
	overview: {
		title: 'What I have noted',
		loading: 'The names are being loaded.',
		noNames: 'The names cannot be loaded right now. The things are called by their number, categories cannot be chosen, and how many there are in all is not known.',
		share: 'Share collected',
		shareNote: 'Counted among all things of the present game data that the choice of type and category leaves. Not every one of them has to be obtainable. Things about which nothing is noted are not counted as missing. Things whose name is not shown on this site are not counted at all.',
		filter: 'Narrow my records',
		type: 'Type',
		types: { item: 'Items', recipe: 'Recipes' } satisfies Record<RecordType, string>,
		category: 'Category of the item',
		state: 'My note',
		any: 'No choice',
		stateNone: (axis: string) => `${axis}: nothing noted`,
		gone: `Not in the present game data, or ${statesEn.notShown}`,
		favorites: 'Only favourites',
		list: 'My records, one by one',
		listNote: 'Only things about which you have noted something.',
		found: (n: number) => (n === 1 ? '1 record' : `${n} records`),
		page: (n: number, of: number) => `Page ${n} of ${of}`,
		before: 'Previous page',
		next: 'Next page',
		forget: 'Delete note',
		forgetOne: (name: string) => `Delete note: ${name}`,
		forgotten: 'The note was deleted.'
	},
	kept: (n: number) => (n === 0 ? 'Nothing is noted on this device yet.' : `Something is noted about ${n} things on this device.`),
	backup: {
		title: 'Backup and restore',
		note: 'The file has the numbers of the things on this site and what you noted, and nothing else.',
		save: 'Save a backup file',
		saved: (n: number) => `The file has ${n} records. Your browser says where it was saved.`,
		nothing: 'There is nothing to save yet.',
		restore: 'Restore',
		file: 'Backup file of this site',
		reading: 'The file is being checked.',
		problem: {
			too_large: 'This file is too large to be a backup of this site.',
			empty: 'This file is empty.',
			not_json: 'This file cannot be read. It is no backup, or it is damaged.',
			not_ours: 'This file is no backup of this site.',
			newer: 'This file is from a later version of this site. Load the page again and try once more.',
			damaged: 'This backup is damaged. No part of it was used.'
		} satisfies Record<FileProblem, string>,
		unreadable: 'The browser could not read this file.',
		unchanged: 'Your records are unchanged.',
		preview: 'What the file would change',
		written: (when: string) => `The file was written on ${when}.`,
		added: (n: number) => `Answers that would be added: ${n}`,
		same: (n: number) => `Answers that are the same: ${n}`,
		onlyHere: (n: number) => `Answers that only this device has, and that stay: ${n}`,
		conflicts: (n: number) => `Answers that differ: ${n}`,
		conflictNote: 'Nothing is chosen for you. Choose for each one which answer stays.',
		here: (answer: string, when: string) => `This device: ${answer} (${when})`,
		inFile: (answer: string, when: string) => `The file: ${answer} (${when})`,
		gone: (n: number) => `Things in the file that the present game data does not have, or that are ${statesEn.notShown}: ${n}. Their records are kept.`,
		noNames: 'The names cannot be loaded right now. The things are called by their number.',
		apply: 'Restore',
		cancel: 'Change nothing',
		open: (n: number) => `Still to choose: ${n}`,
		nothingNew: 'The file has nothing that is not already here.',
		done: 'The file was restored.',
		cancelled: 'Nothing was changed.'
	},
	recipe: 'Recipe',
	/** Also on the other pages. */
	nameless: capital(statesEn.nameUnknown),
	/** Without a number: that of a label changes with every release. */
	namelessLabel: capital(statesEn.nameUnknown),
	/** Below a field, about what it does not offer. */
	alikeLabels: (n: number) => `Not offered, because without a confirmed name they cannot be told apart: ${n}`,
	shownIn: 'shown in',
	withheldThing: (id: string) => `Number ${id} (the name is not shown)`,
	/** The names are not loaded. */
	number: (id: string) => `Number ${id}`,
	goneThing: (id: string) => `Number ${id} (not in the present game data, or ${statesEn.notShown})`
};

export const recordsJa: typeof recordsEn = {
	title: '自分の記録',
	off: '自分の記録を付けるには、JavaScriptとブラウザの保存領域が必要です。このページのほかの機能は、なくても使えます。',
	where: '記録は、この端末のこのブラウザだけに保存されます。サイトには送信されません。ブラウザでこのサイトのデータを消去すると、記録も消えます。',
	toBackup: '記録の一覧・バックアップと復元',
	axes: { obtained: '取得', owned: '所持', learned: '習得', unlocked: '解放' },
	yes: { obtained: '取得済み', owned: '所持', learned: '習得済み', unlocked: '解放済み', favorite: 'お気に入り' },
	no: { obtained: '未取得', owned: '未所持', learned: '未習得', unlocked: '未解放', favorite: 'お気に入りではない' },
	answer: { yes: 'はい', no: 'いいえ', none: '未入力' },
	favorite: 'お気に入り',
	nothing: '未入力',
	saved: 'この端末に保存しました。',
	problem: {
		unavailable: 'このブラウザでは、サイトのデータを保存できません(プライベートウィンドウなど)。ここでは記録を付けられません。',
		full: '保存できませんでした。ブラウザの保存領域に空きがありません。以前の記録はそのままです。',
		newer: 'この記録は、サイトの新しい版で書かれています。ページを読み込み直してください。何も変更していません。',
		meanwhile: '保存しませんでした。その間に、別のタブで記録が変更されました。もう一度比較を確認してください。',
		failed: '保存できませんでした。以前の記録はそのままです。ページを読み込み直して、もう一度お試しください。'
	},
	many: {
		title: '複数のアイテムにまとめて記録',
		form: '選択したアイテムに記録',
		select: '選択',
		selectOne: (name) => `選択: ${name}`,
		all: '表示中のすべてを選択',
		none: '選択をすべて解除',
		what: '記録する内容',
		choose: '選んでください',
		forget: (axis) => `${axis}: 未入力に戻す`,
		apply: '選択したアイテムに記録する',
		count: (n) => `${n}件を選択中`,
		nothingSelected: 'アイテムを1件以上選択してください。',
		nothingChosen: '記録する内容を選んでください。',
		done: (n) => `${n}件に保存しました。`,
		replaced: (n) => `うち${n}件は、別の内容から変更しました。`,
		undo: '元に戻す',
		undone: '元に戻しました。'
	},
	left: (n) => `その後に変更されたため、そのままにしたもの: ${n}件`,
	own: '自分の記録',
	share: (axis, yes, total, percent) => `${axis}: ${total}件中${yes}件${percent === null ? '' : ` (${percent})`}`,
	counted: (axis, yes) => `${axis}: ${yes}件`,
	restOf: (no, count, none) => `${no}: ${count}件、未入力: ${none}件`,
	notCounted: (n) => `名称を表示していないため、数えていないもの: ${n}件`,
	stop: '。',
	under: (percent) => `${percent}未満`,
	open: {
		title: '「いいえ」と記録したものと、未入力のもの',
		question: '項目',
		note: '入手方法は、分かっている範囲で各ページにあります。ここにあるものが入手できるとは限りません。',
		no: (answer) => `自分で記録した内容: ${answer}`,
		none: (axis) => `未入力の項目: ${axis}`,
		noneNote: 'この項目にまだ答えていない対象です。持っているかどうかは、このサイトには分かりません。',
		count: (n) => `${n}件`,
		withheld: (n) => `このサイトで名称を表示していないため、分類にかかわらず、どちらの一覧にも含めていないもの: ${n}件`,
		withheldHere: (n) => `このサイトで名称を表示していないため、どちらの一覧にも含めていないもの: ${n}件`,
		gone: (n) => `「いいえ」と記録していて、現在のゲームデータにないか、現在表示していないもの: ${n}件。記録の一覧で確認できます。`,
		noNames: '現在、名称を読み込めないため、一覧を表示できません。いったん閉じて開き直すと、もう一度読み込みます。'
	},
	narrow: {
		title: '自分の記録で絞り込む',
		note: '検索結果のすべてのページが対象です。選んだ内容はサイトに送信されず、このタブでだけブラウザが覚えています。',
		loading: '検索結果をすべて読み込んでいます。',
		on: '自分の記録で絞り込んでいます。',
		off: 'すべての検索結果を表示しています。',
		failed: '現在、絞り込みができないため、すべての検索結果を表示しています。選び直すと、もう一度試します。',
		results: (answers) => `自分の記録で絞り込み: ${answers.join(' + ')}`,
		count: (n, total) => `見つかった${total}件のうち${n}件`,
		noneNote: '「未入力」は、その項目にまだ答えていないという意味です。持っているかどうかは、このサイトには分かりません。'
	},
	overview: {
		title: '記録した内容',
		loading: '名称を読み込んでいます。',
		noNames: '現在、名称を読み込めません。対象は番号で表示します。分類は選べず、全体の件数も分かりません。',
		share: '収集の割合',
		shareNote: '現在のゲームデータにある対象のうち、選んだ種類と分類に当てはまるものすべてに対する割合です。すべてが入手できるとは限りません。未入力の対象は、持っていないものとして数えません。このサイトで名称を表示していない対象は、全体の件数にも含めません。',
		filter: '自分の記録を絞り込む',
		type: '種類',
		types: { item: 'アイテム', recipe: 'レシピ' },
		category: 'アイテムの分類',
		state: '記録の内容',
		any: '指定なし',
		stateNone: (axis) => `${axis}: 未入力`,
		gone: '現在のゲームデータにないか、現在表示していないもの',
		favorites: 'お気に入りだけ',
		list: '記録の一覧',
		listNote: '何かを記録した対象だけを表示します。',
		found: (n) => `${n}件の記録`,
		page: (n, of) => `${of}ページ中${n}ページ目`,
		before: '前のページ',
		next: '次のページ',
		forget: '記録を削除',
		forgetOne: (name) => `記録を削除: ${name}`,
		forgotten: '記録を削除しました。'
	},
	kept: (n) => (n === 0 ? 'この端末には、まだ記録がありません。' : `この端末には、${n}件の対象についての記録があります。`),
	backup: {
		title: 'バックアップと復元',
		note: 'ファイルに入るのは、このサイトでの番号と、自分で記録した内容だけです。',
		save: 'バックアップファイルを保存',
		saved: (n) => `${n}件の記録をファイルに書き出しました。保存先はブラウザで確認できます。`,
		nothing: '保存する記録がまだありません。',
		restore: '復元',
		file: 'このサイトのバックアップファイル',
		reading: 'ファイルを確認しています。',
		problem: {
			too_large: 'このサイトのバックアップとしては大きすぎるファイルです。',
			empty: 'ファイルが空です。',
			not_json: 'ファイルを読み取れません。バックアップではないか、破損しています。',
			not_ours: 'このサイトのバックアップではありません。',
			newer: 'サイトの新しい版で作られたファイルです。ページを読み込み直して、もう一度お試しください。',
			damaged: 'バックアップが破損しています。内容は一切使用していません。'
		},
		unreadable: 'ブラウザがファイルを読み取れませんでした。',
		unchanged: '記録は変更していません。',
		preview: 'ファイルを復元した場合の変更',
		written: (when) => `ファイルの作成日時: ${when}`,
		added: (n) => `追加される内容: ${n}件`,
		same: (n) => `同じ内容: ${n}件`,
		onlyHere: (n) => `この端末だけにあり、そのまま残る内容: ${n}件`,
		conflicts: (n) => `内容が異なるもの: ${n}件`,
		conflictNote: '自動では選びません。残す内容を1件ずつ選んでください。',
		here: (answer, when) => `この端末: ${answer} (${when})`,
		inFile: (answer, when) => `ファイル: ${answer} (${when})`,
		gone: (n) => `現在のゲームデータにないか、現在表示していない対象: ${n}件。記録は残します。`,
		noNames: '現在、名称を読み込めません。対象は番号で表示します。',
		apply: '復元する',
		cancel: '何も変更しない',
		open: (n) => `まだ選んでいないもの: ${n}件`,
		nothingNew: 'ファイルの内容は、すべてこの端末にあります。',
		done: 'ファイルを復元しました。',
		cancelled: '何も変更しませんでした。'
	},
	recipe: 'レシピ',
	nameless: statesJa.nameUnknown,
	namelessLabel: statesJa.nameUnknown,
	alikeLabels: (n) => `名称未確認で互いに区別できないため、選択肢に含めていないもの: ${n}件`,
	shownIn: '表示言語:',
	withheldThing: (id) => `番号 ${id} (名称は表示していません)`,
	number: (id) => `番号 ${id}`,
	goneThing: (id) => `番号 ${id} (現在のゲームデータにないか、${statesJa.notShown})`
};

export type RecordMessages = typeof recordsEn;
/** In the script: the words of the interface as the page has it. */
export const messagesOf = (document: Document): RecordMessages =>
	document.getElementById('content')?.closest('[lang]')?.getAttribute('lang') === 'ja' ? recordsJa : recordsEn;
/** The scripts know these two languages. What they fill says so on a page in another one. */
export const scriptLang = (locale: Locale): 'en' | undefined => (locale === 'ja' || locale === 'en' ? undefined : 'en');
