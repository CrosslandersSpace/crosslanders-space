/** Interface texts about the quests, their list and what comes before one. Our own words. */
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
	list: 'List of quests',
	notInRelease: (what: string) => `This version of the data does not say anything about: ${what}.`,
	/** The files were read, and have nothing at the place for it. */
	noneInFiles: (what: string) => `The game files were read and name none of these for this quest: ${what}.`,
	/** Of a quest that gives something, above what comes before it. */
	relation: {
		completion_requires: 'To complete this quest, these have to be completed',
		listed_at_level: 'Listed at these levels'
	},
	levelNote: 'The levels only list the quest. Whether it can be accepted there is not confirmed.',
	/** On the page of the levels, above the quests of one. */
	atLevel: 'Quests listed at this level'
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
	list: 'クエストの一覧',
	notInRelease: (what) => `現在のデータの版には、次の情報が含まれていません: ${what}`,
	noneInFiles: (what) => `ゲームデータを確認しましたが、このクエストには次の項目の指定がありません: ${what}`,
	relation: {
		completion_requires: 'このクエストの完了に、完了が必要なクエスト',
		listed_at_level: 'このクエストが載っているレベル'
	},
	levelNote: 'レベルの一覧に載っているだけで、そのレベルで受注できるかどうかは未確認です。',
	atLevel: 'このレベルに載っているクエスト'
};
