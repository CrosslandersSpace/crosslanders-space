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
	recipeNote: 'Quests with a recipe as a reward.',
	completionNote: 'Another quest can only be completed after these.',
	text: 'Name or part of it, in any language of the game',
	by: 'What the name is',
	ways: {
		name: 'The quest',
		goal: 'What an objective names',
		goal_condition: 'Something that meets the condition of an objective',
		unlock: 'An item whose recipe is a reward'
	},
	peopleNote: 'For the levels of a person, look for the name.',
	conditionNote: 'What you looked for meets the condition of an objective of these quests.',
	/** With a kind of objective and a name. */
	apartNote: 'Kind and name can belong to two objectives of a quest.',
	apply: 'Show',
	noGiver: 'Without “Given by”, who gives it is not stated.',
	inOrder: 'This is not the order in the game.',
	list: 'List of quests',
	notInRelease: (what: string) => `Missing here: ${what}.`,
	/** The files were read, and have nothing at the place for it. */
	noneInFiles: (what: string) => `None: ${what}.`,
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
	recipeNote: '報酬がレシピのクエストです。',
	completionNote: 'ほかのクエストを完了するために、完了が必要なクエストです。',
	text: '名称またはその一部(ゲームのどの言語でも可)',
	by: '名称が指すもの',
	ways: {
		name: 'クエスト',
		goal: '目標が指定しているもの',
		goal_condition: '目標の条件に合うもの',
		unlock: '報酬のレシピで作れるアイテム'
	},
	peopleNote: '人物のレベルの目標は、その人物の名称で探せます。',
	conditionNote: '探しているものは、これらのクエストの目標の条件に合います。',
	apartNote: '目標の種類と名称は、別々の目標に当てはまる場合があります。',
	apply: '表示',
	noGiver: '「依頼主」がないものは、依頼主の記載がありません。',
	inOrder: 'ゲーム内の順序ではありません。',
	list: 'クエストの一覧',
	notInRelease: (what) => `ここに情報がない項目: ${what}`,
	noneInFiles: (what) => `なし: ${what}`,
	relation: {
		completion_requires: 'このクエストの完了に、完了が必要なクエスト',
		listed_at_level: 'このクエストが載っているレベル'
	},
	levelNote: 'レベルの一覧に載っているだけで、そのレベルで受注できるかどうかは未確認です。',
	atLevel: 'このレベルに載っているクエスト'
};
