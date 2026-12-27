import type { FileProblem } from './records/backup.ts';
import type { Field, RecordAxis } from './records/model.ts';
import type { RecordProblem } from './records/store.ts';

/*
 * Interface texts of the reader's own records. The script of these pages brings them along too, so nothing
 * else belongs in here.
 */
export const recordsEn = {
	title: 'My record',
	/** Before the script runs, and if it never does. */
	off: 'To keep records of your own, this site needs JavaScript and the storage of your browser. Everything else on this page works without them.',
	where: 'Your records are only in this browser on this device. They are not sent to the site. They are lost if the data of this site is cleared in the browser.',
	toBackup: 'Backup and restore',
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
		all: 'Select all on this page',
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
	own: 'My records',
	kept: (n: number) => (n === 0 ? 'Nothing is noted on this device yet.' : `Something is noted about ${n} things on this device.`),
	backup: {
		title: 'Backup',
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
		gone: (n: number) => `Things in the file that the present game data does not have: ${n}. Their records are kept.`,
		noNames: 'The names cannot be loaded right now. The things are called by their number.',
		apply: 'Restore',
		cancel: 'Change nothing',
		open: (n: number) => `Still to choose: ${n}`,
		nothingNew: 'The file has nothing that is not already here.',
		done: 'The file was restored.',
		cancelled: 'Nothing was changed.'
	},
	/** A thing that has no name here. */
	number: (id: string) => `Number ${id}`,
	goneThing: (id: string) => `Number ${id} (not in the present game data)`
};

export const recordsJa: typeof recordsEn = {
	title: '自分の記録',
	off: '自分の記録を付けるには、JavaScriptとブラウザの保存領域が必要です。このページのほかの機能は、なくても使えます。',
	where: '記録は、この端末のこのブラウザだけに保存されます。サイトには送信されません。ブラウザでこのサイトのデータを消去すると、記録も消えます。',
	toBackup: 'バックアップと復元',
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
		all: 'このページのすべてを選択',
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
	own: '自分の記録',
	kept: (n) => (n === 0 ? 'この端末には、まだ記録がありません。' : `この端末には、${n}件の対象についての記録があります。`),
	backup: {
		title: 'バックアップ',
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
		gone: (n) => `現在のゲームデータにない対象: ${n}件。記録は残します。`,
		noNames: '現在、名称を読み込めません。対象は番号で表示します。',
		apply: '復元する',
		cancel: '何も変更しない',
		open: (n) => `まだ選んでいないもの: ${n}件`,
		nothingNew: 'ファイルの内容は、すべてこの端末にあります。',
		done: 'ファイルを復元しました。',
		cancelled: '何も変更しませんでした。'
	},
	number: (id) => `番号 ${id}`,
	goneThing: (id) => `番号 ${id} (現在のゲームデータにはありません)`
};

export type RecordMessages = typeof recordsEn;
/** In the script: the words of the interface as the page has it. */
export const messagesOf = (document: Document): RecordMessages =>
	document.getElementById('content')?.closest('[lang]')?.getAttribute('lang') === 'ja' ? recordsJa : recordsEn;
