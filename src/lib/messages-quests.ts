import { statesEn, statesJa } from './messages-states.ts';

/** Interface texts about the connections of quests and their map. Our own words. */
export const questsEn = {
	filter: 'Limit the list',
	anyKind: 'All kinds',
	anyGiver: 'Everyone',
	linked: 'Connections',
	anyLinked: 'With or without',
	linkedTo: { quest: 'With another quest', level: 'Listed at a level', days: 'With words about days' },
	goal: 'Kind of objective',
	anyGoal: 'All kinds',
	unlock: 'What it unlocks',
	anyUnlock: 'With or without',
	/** The first is only a candidate, which the page adds. */
	unlocks: { recipe: 'A recipe, as a reward', completion: 'The completion of another quest' },
	recipeNote: 'The reward only stands for a recipe. Things that a quest gives are its rewards, and are not looked for here.',
	completionNote: 'Another quest can only be completed after these. This is no condition to accept it.',
	text: 'Name or part of a name to look for, in any language of the game',
	by: 'What the name is',
	ways: {
		name: 'The quest',
		goal: 'An item, person, quest or place that an objective names',
		goal_condition: 'Something that meets the condition of an objective',
		unlock: 'An item whose recipe is a reward'
	},
	peopleNote: 'An objective about the levels of a person is found by the name of the person.',
	conditionNote: 'An objective of these quests asks for a condition, and what you looked for is listed as meeting it.',
	/** With a kind of objective and a name. */
	apartNote: 'The kind and the name can belong to two different objectives of a quest.',
	apply: 'Show',
	noGiver: 'Entries that name no one under “Given by”: who gives them is not stated.',
	inOrder: 'The order of the list says nothing about the order in the game.',
	map: 'Map of connections',
	mapOf: (n: number) => `Map of connections (${n} groups)`,
	list: 'List of quests',
	/** In a row of the list, beside the name. */
	onMap: 'On the map',
	showOnMap: 'Show on the map of connections',
	mapNote: 'Only what the game files state is drawn. The map does not say when a quest can be accepted, or which one comes next.',
	/** What is only said in words. */
	notDrawn: 'Levels that list a quest and words about days are not drawn. They stand on the page of the quest.',
	groups: 'Groups of connected quests',
	/** Behind the name of one quest of the group. */
	andOthers: (n: number) => `and ${n} more`,
	noGroups: `No connection between two quests is confirmed. ${statesEn.notNone}`,
	alone: `No connection of this quest with another one is confirmed. ${statesEn.notNone}`,
	aloneInKind: `No connection of this kind is confirmed for this quest. ${statesEn.notNone}`,
	only: 'Kinds of connections',
	allKinds: 'All kinds',
	drawing: 'Drawing',
	drawingNote: 'The drawing can be wider than the screen and moves sideways. The list below it says the same.',
	toList: 'Go to the list',
	size: { title: 'Size of the drawing', fit: 'All of it', usual: 'Usual', large: 'Large' },
	legend: 'What the lines mean',
	asList: 'The same as a list',
	column: (n: number) => `Column ${n}`,
	columnNote:
		'The number of a column is the longest chain of arrows that leads up to it. Quests in one column stand side by side: the lines give them no order.',
	circle: 'These quests lead back to each other. Where this begins is not confirmed:',
	moreOnPage: (n: number) => `${n} more on its page, without a confirmed quest`,
	chosen: 'chosen',
	guidance: 'Steps of the guidance',
	/** Of a stage. */
	noQuest: 'No quest is named',
	stagesWithoutQuest: (stages: string) => `Stages that name no quest: ${stages}`,
	guideNote: 'By stage. Quests of one stage have no order, and the stages are no conditions.',
	days: 'Words about days',
	daysNote: 'Only the wording of the game. It is no condition and no number of days.',
	day: { next_calendar_day: '“Next day”', tomorrow: '“Tomorrow”', overnight: '“Overnight”' },
	textOf: 'in a text of',
	objective: (n: number) => `objective ${n}`,
	notInRelease: (what: string) => `This version of the data does not say anything about: ${what}.`,
	/** The files were read, and have nothing at the place for it. */
	noneInFiles: (what: string) => `The game files were read and name none of these for this quest: ${what}.`,
	connections: 'Connections',
	connectionsNote: 'None of this says when the quest can be accepted.',
	/** What the quests below are to the quest of the page. `to`: an arrow leads from them to it. */
	relation: {
		completion_requires: {
			to: 'To complete this quest, these have to be completed',
			from: 'These need this quest to be completed'
		},
		guide_step: { to: 'The guidance of this quest points to', from: 'The guidance of these quests points here' },
		narrative_transition: { to: 'The story leads here from', from: 'The story leads from here to' },
		listed_at_level: { to: 'Listed at these levels', from: 'Listed at these levels' },
		unknown: {
			to: 'Named by these, in a way that is not confirmed',
			from: 'Names these, in a way that is not confirmed'
		}
	},
	levelNote: 'The levels only list the quest. Whether it can be accepted there is not confirmed.',
	/** On the page of the levels, above the quests of one. */
	atLevel: 'Quests listed at this level',
	/** What a line of the drawing means. */
	line: {
		completion_requires: 'The quest at the arrowhead can only be completed after the other one is.',
		guide_step: 'The guidance of the other quest points to the one at the ring. The number is the stage. No condition and no order of the two.',
		narrative_transition: 'The story leads on to the quest at the arrowhead. No condition of the game.',
		unknown: 'The two are connected in a way that is not confirmed. The direction is not confirmed either.'
	},
	/** The same, as a choice. */
	kind: {
		completion_requires: 'Needed for completion',
		guide_step: 'Steps of the guidance',
		narrative_transition: 'Story',
		unknown: 'Kind not confirmed'
	}
};
export type QuestMessages = typeof questsEn;

export const questsJa: QuestMessages = {
	filter: '一覧を絞り込む',
	anyKind: 'すべての種類',
	anyGiver: '指定なし',
	linked: 'つながり',
	anyLinked: '指定なし',
	linkedTo: { quest: 'ほかのクエストとつながりがある', level: 'レベルに載っている', days: '日についての文言がある' },
	goal: '目標の種類',
	anyGoal: 'すべての種類',
	unlock: '解放につながるもの',
	anyUnlock: '指定なし',
	unlocks: { recipe: 'レシピ(報酬として)', completion: 'ほかのクエストの完了' },
	recipeNote: '報酬がレシピを表しているだけです。クエストで受け取るアイテムは報酬であり、ここでは探していません。',
	completionNote: 'ほかのクエストを完了するために、完了が必要なクエストです。受注条件ではありません。',
	text: '探す名称またはその一部(ゲームのどの言語でも可)',
	by: '名称が指すもの',
	ways: {
		name: 'クエスト',
		goal: '目標が指定しているアイテム・人物・クエスト・場所',
		goal_condition: '目標の条件に合うもの',
		unlock: '報酬のレシピで作れるアイテム'
	},
	peopleNote: '人物のレベルについての目標は、その人物の名称で見つかります。',
	conditionNote: 'これらのクエストの目標は条件を指定しています。探しているものは、その条件に合うものとして載っています。',
	apartNote: '目標の種類と名称は、同じクエストの別々の目標に当てはまる場合があります。',
	apply: '表示',
	noGiver: '「依頼主」がない項目では、依頼主は記載されていません。',
	inOrder: '一覧の並びは、ゲーム内の順序を示すものではありません。',
	map: 'つながりの図',
	mapOf: (n) => `つながりの図 (${n}組)`,
	list: 'クエストの一覧',
	onMap: '図で見る',
	showOnMap: 'つながりの図で見る',
	mapNote: 'ゲームデータに書かれているつながりだけを示します。いつ受注できるか、次にどれを進めるかは示していません。',
	notDrawn: 'クエストが載っているレベルと、日についての文言は図に含みません。クエストの詳細ページに記載しています。',
	groups: 'つながっているクエストの組',
	andOthers: (n) => `ほか${n}件`,
	noGroups: `クエスト同士のつながりは確認できていません。${statesJa.notNone}`,
	alone: `このクエストとほかのクエストのつながりは確認できていません。${statesJa.notNone}`,
	aloneInKind: `このクエストには、この種類のつながりは確認できていません。${statesJa.notNone}`,
	only: 'つながりの種類',
	allKinds: 'すべての種類',
	drawing: '図',
	drawingNote: '図が画面より広いときは横に動かせます。下の一覧でも同じ内容を読めます。',
	toList: '一覧へ移動',
	size: { title: '図の大きさ', fit: '全体を表示', usual: '標準', large: '拡大' },
	legend: '線の意味',
	asList: '同じ内容の一覧',
	column: (n) => `${n}列目`,
	columnNote: '列の番号は、そこへ至る矢印の最も長いつながりの数で決まります。同じ列のクエストは並列で、線は互いの順序を示しません。',
	circle: '次のクエストは互いにつながって一周しています。どこから始まるかは未確認です:',
	moreOnPage: (n) => `クエストが未確認のつながりがほかに${n}件(詳細ページに記載)`,
	chosen: '選択中',
	guidance: '案内の段階',
	noQuest: 'クエストの指定なし',
	stagesWithoutQuest: (stages) => `クエストの指定がない段階: ${stages}`,
	guideNote: '段階ごとに示します。同じ段階のクエストに順序はなく、段階は条件ではありません。',
	days: '日についての文言',
	daysNote: 'ゲーム内の文言だけを示します。条件や日数を示すものではありません。',
	day: { next_calendar_day: '「翌日」', tomorrow: '「明日」', overnight: '「一晩」' },
	textOf: '次の文章内:',
	objective: (n) => `目標${n}`,
	notInRelease: (what) => `現在のデータの版には、次の情報が含まれていません: ${what}`,
	noneInFiles: (what) => `ゲームデータを確認しましたが、このクエストには次の項目の指定がありません: ${what}`,
	connections: 'つながり',
	connectionsNote: 'いずれも、いつ受注できるかを示すものではありません。',
	relation: {
		completion_requires: {
			to: 'このクエストの完了に、完了が必要なクエスト',
			from: '完了するために、このクエストの完了が必要なクエスト'
		},
		guide_step: { to: 'このクエストの案内が指しているクエスト', from: '案内でこのクエストを指しているクエスト' },
		narrative_transition: { to: '物語がここへ続くクエスト', from: '物語がここから続くクエスト' },
		listed_at_level: { to: 'このクエストが載っているレベル', from: 'このクエストが載っているレベル' },
		unknown: {
			to: 'このクエストを挙げているクエスト(つながりの種類は未確認)',
			from: 'このクエストが挙げているクエスト(つながりの種類は未確認)'
		}
	},
	levelNote: 'レベルの一覧に載っているだけで、そのレベルで受注できるかどうかは未確認です。',
	atLevel: 'このレベルに載っているクエスト',
	line: {
		completion_requires: '矢印の先のクエストを完了するには、元のクエストの完了が必要です。',
		guide_step: '丸印の側のクエストを、もう一方のクエストの案内が指しています。数字は段階です。条件でも、2つの順序でもありません。',
		narrative_transition: '物語が、矢印の先のクエストへ続きます。ゲーム内の条件ではありません。',
		unknown: 'つながりの種類と向きは未確認です。'
	},
	kind: {
		completion_requires: '完了に必要',
		guide_step: '案内の段階',
		narrative_transition: '物語',
		unknown: '種類は未確認'
	}
};
