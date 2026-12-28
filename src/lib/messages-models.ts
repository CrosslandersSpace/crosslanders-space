import type { Difference, DyePlace } from './contracts/assets.ts';

const size = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** The viewer of models. Its words are all in the page; the script only shows them. */
export const modelsEn = {
	title: '3D view',
	/** The program of the viewer comes with the first model. */
	open: (bytes: number, program: number) => `Show in 3D (about ${size(bytes + program)})`,
	close: 'Close the 3D view',
	off: 'The 3D view needs JavaScript. Everything else on this page works without it.',
	loading: 'Loading the model…',
	noWebgl: 'This browser cannot draw in 3D (WebGL is missing or switched off). Everything else on this page works without it.',
	failed: 'The model could not be loaded. Please try again later.',
	ready: 'The model is shown.',
	/** For who does not see it. */
	picture: (name: string) => `3D model: ${name}`,
	how: 'Drag sideways to turn. Two fingers, or the wheel after a click on the picture, bring it closer. With the keyboard: arrow keys, + and −, 0 for the beginning.',
	controls: 'View',
	left: 'Turn left',
	right: 'Turn right',
	up: 'From higher',
	down: 'From lower',
	nearer: 'Closer',
	farther: 'Farther away',
	reset: 'Back to the beginning',
	dyes: 'Colors',
	place: (place: DyePlace) => (place === 'item' ? 'Dye' : place === 'accent' ? 'Accent dye' : `Dye for part ${place.slice(5)}`),
	original: 'As it is',
	person: 'Figure',
	personNote: 'The other clothes are what a new character wears, as far as the game files say.',
	pose: 'Pose',
	/** 0 stands for its number. */
	poseNumber: 'Pose 0',
	stand: 'Standing',
	walk: 'Walking',
	open_arms: 'Arms open',
	hip: 'Hand on the hip',
	peace: 'Peace sign',
	sit: 'Sitting',
	skin: 'Skin tone',
	tone: 'Tone 0',
	accent: 'Many of these dyes have a second color in the game. It is not shown here.',
	dyeNote: 'The dyes that meet the condition in the game files. This was not tried in the game.',
	/** Once for all of them, instead of a warning for each thing. */
	note: 'Made from the game files for this site. Surfaces, light and movement can look different in the game.',
	invented: 'This model is invented, like all sample data.',
	gaps: (what: string[]) => `Not shown here as in the game: ${what.join(', ')}.`,
	differs: {
		surface_marks: 'marks on the surface',
		pattern: 'patterns',
		foliage_texture: 'leaves',
		metal: 'shine of metal',
		glow: 'glow',
		glass: 'glass',
		water: 'water',
		movement: 'movement',
		season_colour: 'colors that change with the season',
		painting: 'the picture in the frame',
		marking_colour: 'the color of marks on the face',
		pattern_place: 'the exact place of a pattern',
		light: 'light in windows'
	} satisfies Record<Difference, string>
};
export type ModelMessages = typeof modelsEn;
/** Bytes of the script of the viewer, as it is sent. tests/browser/models.test.ts compares it with the build. */
export const PROGRAM = 140_000;
/** For the script of the viewer, which has no words of its own. */
export const viewerWords = (t: ModelMessages) => ({
	'data-loading': t.loading,
	'data-failed': t.failed,
	'data-no-webgl': t.noWebgl,
	'data-ready': t.ready,
	'data-original': t.original,
	'data-places': JSON.stringify({
		...Object.fromEntries((['item', 'accent', 'part-0'] as const).map((p) => [p, t.place(p)])),
		poses: t.pose,
		pose: t.poseNumber,
		'pose-stand': t.stand,
		'pose-walk': t.walk,
		'pose-open': t.open_arms,
		'pose-hip': t.hip,
		'pose-peace': t.peace,
		'pose-sit': t.sit,
		skin: t.skin,
		tone: t.tone
	})
});
export const modelsJa: ModelMessages = {
	title: '3D表示',
	open: (bytes, program) => `3Dで表示する（約${size(bytes + program)}）`,
	close: '3D表示を閉じる',
	off: '3D表示にはJavaScriptが必要です。このページのほかの内容は、なくても見られます。',
	loading: 'モデルを読み込んでいます…',
	noWebgl: 'このブラウザーでは3Dを描画できません（WebGLがないか、無効になっています）。このページのほかの内容はそのまま見られます。',
	failed: 'モデルを読み込めませんでした。時間をおいてもう一度お試しください。',
	ready: 'モデルを表示しました。',
	picture: (name) => `3Dモデル: ${name}`,
	how: '横になぞると回ります。2本の指、または画像をクリックした後のホイールで拡大・縮小します。キーボードでは矢印キー、＋と−、0で最初の向きに戻ります。',
	controls: '見え方',
	left: '左へ回す',
	right: '右へ回す',
	up: '上から見る',
	down: '下から見る',
	nearer: '拡大',
	farther: '縮小',
	reset: '最初の向きに戻す',
	dyes: '色',
	place: (place) => (place === 'item' ? '染料' : place === 'accent' ? 'アクセントの染料' : `部位${place.slice(5)}の染料`),
	original: '元の色',
	person: '人物',
	personNote: 'ほかの服は、ゲームファイル上で最初に着ているものです。',
	pose: 'ポーズ',
	poseNumber: 'ポーズ0',
	stand: '立つ',
	walk: '歩く',
	open_arms: '腕を広げる',
	hip: '腰に手を当てる',
	peace: 'ピースサイン',
	sit: '座る',
	skin: '肌の色',
	tone: '色0',
	accent: 'この中の染料の多くは、ゲーム内では2つ目の色を持っています。ここでは表示していません。',
	dyeNote: 'ゲームファイル上の条件に合う染料です。ゲーム内で試したものではありません。',
	note: 'このサイトのためにゲームファイルから作ったモデルです。質感・光・動きはゲーム内と異なることがあります。',
	invented: 'このモデルは、ほかのサンプルデータと同じく架空のものです。',
	gaps: (what) => `ゲーム内のとおりには表示していないもの: ${what.join('、')}`,
	differs: {
		surface_marks: '表面の筆跡のような模様',
		pattern: '柄',
		foliage_texture: '葉の質感',
		metal: '金属の光沢',
		glow: '発光',
		glass: 'ガラス',
		water: '水',
		movement: '動き',
		season_colour: '季節で変わる色',
		painting: '額の中の絵',
		marking_colour: '顔の模様の色',
		pattern_place: '柄の正確な位置',
		light: '窓の光'
	}
};
