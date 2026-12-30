/**
 * How sure the site is of something: one wording for each state, for every page. The other interface texts take
 * these words from here, and tests/contract/wording.test.ts looks for a second wording of the same state.
 */
export const statesEn = {
	/** Nobody has confirmed it. Also if this version of the data has no field for it: then nothing says what the game files state. */
	unknown: 'not confirmed',
	nameUnknown: 'name not confirmed',
	/** The game files were read and do not state it. */
	notStated: 'not stated',
	/** It is stated, and nobody could say what it means. */
	notInterpreted: 'not been interpreted',
	inferred: 'inferred',
	/** Not proven. Never for something that meets a condition. */
	candidate: 'candidate',
	/** An entry asks for a condition, and the thing is listed as one that meets it. */
	meetsCondition: 'listed as meeting a condition',
	/** Above what gives something of a group. How many of it one gets is not given. */
	possibleRewards: 'Possible rewards',
	conflict: 'conflict',
	notApplicable: 'does not apply',
	checked: 'checked in the game',
	/** What the program does, and not only its settings. Nobody saw it in the game, and it is no promise of what happens online. */
	program: 'read from how the game works',
	/** An operator has withdrawn it. It says nothing about how sure it is, and gives no reason. */
	notShown: 'currently not shown',
	/** Behind a sentence that says what is missing. */
	notNone: 'This does not mean that there is none.',
	nothingFound: 'No published information matches these conditions. This does not mean that there is no such thing in the game.'
};

export const statesJa: typeof statesEn = {
	unknown: '未確認',
	nameUnknown: '名称未確認',
	notStated: '記載なし',
	notInterpreted: '解釈できていません',
	inferred: '推定',
	candidate: '候補',
	meetsCondition: '条件に合うものとして掲載',
	possibleRewards: 'もらえるかもしれない報酬',
	conflict: '不一致',
	notApplicable: '対象外',
	checked: 'ゲーム内で確認済み',
	program: 'ゲームの仕組みから読み取り',
	notShown: '現在表示していません',
	notNone: '「存在しない」という意味ではありません。',
	nothingFound: '条件に一致する公開情報はありません。ゲーム内に存在しないという意味ではありません。'
};

/** At the start of a sentence. */
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
