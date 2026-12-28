import { statesEn, statesJa } from './messages-states.ts';

/** Interface texts about what a character is and who else is in their quests. Our own words. */
export const loreEn = {
	nature: 'Person or spirit',
	natureOf: { person: 'person', spirit: 'spirit', both_stated: 'person and spirit, each in a text of the game', person_by_tag: 'spirit in a text of the game, person by a tag that is not explained', spirit_by_tag: 'person in a text of the game, spirit by a tag that is not explained' },
	/** Behind the word, if a text of the game says it. */
	byText: 'A text of the game says so.',
	relations: 'Others in the quests of this character',
	relationsNote: 'These are only references in the game files. They do not say how the characters know each other, or when in a story it happens.',
	relation: {
		speaks: 'Speak in the texts of a quest that this character gives',
		aim: 'Named by an objective of a quest that this character gives',
		level_quest: 'Give a quest that a level of this character lists'
	},
	/** Above quests that name a figure with the same name and look. */
	lookalike: 'Quests with a figure of the same name and look',
	lookalikeNote: 'An objective of these quests names it. Whether it is this character is not stated.',
	unsaid: 'The pages of some of these quests do not name them.',
	withoutId: (n: number) => `Others that are ${statesEn.unknown}: ${n}`,
	sameName: (n: number) => (n === 1 ? '1 other character on this site has the same name.' : `${n} other characters on this site have the same name.`)
};

export const loreJa: typeof loreEn = {
	nature: '人物か精霊か',
	natureOf: { person: '人物', spirit: '精霊', both_stated: '人物と精霊の両方(それぞれゲーム内の文章による)', person_by_tag: 'ゲーム内の文章では精霊、説明のないタグでは人物', spirit_by_tag: 'ゲーム内の文章では人物、説明のないタグでは精霊' },
	byText: 'ゲーム内の文章に記載があります。',
	relations: 'この人物のクエストに出てくる相手',
	relationsNote: 'ゲームデータにある参照だけを示します。お互いの間柄や、物語のどの時点のことかを示すものではありません。',
	relation: {
		speaks: 'この人物が依頼主のクエストの文章で話す相手',
		aim: 'この人物が依頼主のクエストの目標に指定されている相手',
		level_quest: 'この人物のレベルに載っているクエストの依頼主'
	},
	lookalike: '同じ名称と外見の相手が出てくるクエスト',
	lookalikeNote: 'これらのクエストの目標に指定されています。この人物と同じかどうかは記載がありません。',
	unsaid: '一部のクエストのページには、相手の記載がありません。',
	withoutId: (n) => `ほかに${statesJa.unknown}の相手: ${n}`,
	sameName: (n) => `このサイトには、同じ名称の人物や精霊がほかに${n}件あります。`
};
