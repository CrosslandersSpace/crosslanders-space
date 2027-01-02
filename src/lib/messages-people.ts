/** Interface texts about who speaks in the texts of a quest and whose progression it is. Our own words. */
export const peopleEn = {
	speakers: 'Who speaks in the texts of this quest',
	speakersNote: 'Only who has lines in its texts. It does not say who gives the quest or asks for something.',
	/** Beside the names. */
	unknownSpeakers: (n: number) => (n === 1 ? '1 speaker is not confirmed' : `${n} speakers are not confirmed`),
	speaksIn: 'Speaks in the texts of these quests',
	/** Not the person of the progression: only those that this one setting names besides. */
	holders: 'Named for it in the settings for gifts',
	unknownHolders: (n: number) => `${n} not confirmed`
};
export type PeopleMessages = typeof peopleEn;

export const peopleJa: PeopleMessages = {
	speakers: 'このクエストの文章で話す人物',
	speakersNote: '文章の中にせりふがある相手だけを示します。依頼主や、何かを求めている相手を示すものではありません。',
	unknownSpeakers: (n) => `未確認の話者: ${n}`,
	speaksIn: '文章の中で話すクエスト',
	holders: 'ギフトの設定でこのレベルの一覧が指定されている相手',
	unknownHolders: (n) => `未確認 ${n}件`
};
