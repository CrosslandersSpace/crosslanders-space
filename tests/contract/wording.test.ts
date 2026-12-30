import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/lib/messages.ts';
import { capital, statesEn, statesJa } from '../../src/lib/messages-states.ts';

type Text = { key: string; name: string; en: string; ja: string };
/** Every text of the interface. Of a function its source, with the shared words filled in as they are written there. */
const texts: Text[] = [];
const written = (value: unknown, states: Record<string, string>) =>
	String(value)
		.replace(/\$\{capital\(\w+\.(\w+)\)\}/g, (_, state: string) => capital(states[state]!))
		.replace(/\$\{states\w+\.(\w+)\}/g, (_, state: string) => states[state]!)
		// How a build or a test run names an import.
		.replace(/\$\{[^}]*\bcapital\)?\([^}]*\.(\w+)\)\}/g, (_, state: string) => capital(states[state]!))
		.replace(/\$\{[^}]*\.states\w+\.(\w+)\}/g, (_, state: string) => states[state]!);
const collect = (en: object, ja: object, path = '') => {
	for (const [name, value] of Object.entries(en)) {
		const other = (ja as Record<string, unknown>)[name];
		if (typeof value === 'object') collect(value as object, other as object, `${path}${name}.`);
		else texts.push({ key: path + name, name, en: written(value, statesEn), ja: written(other, statesJa) });
	}
};
collect(MESSAGES.en, MESSAGES.ja);
const keysOf = (found: Text[]) => found.map((t) => t.key).sort();

describe('one state has one wording', () => {
	it('in every text that stands for a state alone', () => {
		// What a key with this name says, wherever it is.
		const words = {
			unknown: 'unknown',
			unavailable: 'unknown',
			unresolved: 'unknown',
			no_text: 'nameUnknown',
			not_shown: 'notShown',
			candidate: 'candidate',
			conflict: 'conflict',
			disputed: 'conflict',
			not_applicable: 'notApplicable',
			confirmed_observation: 'checked',
			meetsCondition: 'meetsCondition',
			notNone: 'notNone'
		} as const;
		// Sentences of their own; the tests below look at them. A class without a known group is no state.
		const others = ['outage.', 'systems.meaning.', 'systems.groups.', 'systems.disputed', 'questMap.', 'backlinks.', 'records.problem.', 'boards.problem.'];
		let seen = 0;
		for (const { key, name, en, ja } of texts) {
			if (!Object.hasOwn(words, name) || others.some((o) => key.startsWith(o))) continue;
			const state = words[name as keyof typeof words];
			expect(en.toLowerCase(), key).toContain(statesEn[state].toLowerCase());
			expect(ja, key).toContain(statesJa[state]);
			seen++;
		}
		expect(seen).toBeGreaterThan(20);
	});

	it('and the export without a field is not taken for silent game files', () => {
		for (const words of [MESSAGES.en, MESSAGES.ja])
			for (const kinds of [words.questKinds, words.progressionKinds, words.objectiveKind]) expect(kinds.not_given).toBe(kinds.unknown);
		expect(MESSAGES.en.gap.not_given).toBe(statesEn.notStated);
		expect(MESSAGES.ja.gap.not_given).toBe(statesJa.notStated);
	});

	it('in both languages: what is not confirmed in one is so in the other', () => {
		const differ = texts.filter(({ en, ja }) => /not confirmed|unconfirmed|without a confirmed/i.test(en) !== /未確認/.test(ja));
		// These say in English that no such thing is confirmed.
		expect(keysOf(differ)).toEqual(['objectiveNothing', 'objectiveNothingMark']);
	});

	it.each([
		['not confirmed', /分かっていません|分かりません|不明/, /not known|does not know/, [
			// What the reader has, or what cannot be loaded now, is no state of the game data. The last names a thing without a number here. The first is about the server of the game.
			'person.goodsNote', 'records.narrow.noneNote', 'records.open.noneNote', 'records.overview.noNames', 'sameEntries',
			// The missing thing is the answer itself: it is said once, in the words of a player.
			'screen.noUse', 'screen.noWay', 'screen.onlyKind', 'screen.whereOpen', 'systems.reason.target_without_crosslanders_id'
		]],
		['not interpreted', /解釈できない/, /not understood|worked out|could not be interpreted/, []],
		['conflict', /矛盾/, /contradictory/, []],
		['does not apply', /当てはまりません/, /does not exist/, []]
	])('has no second one for "%s"', (_, ja, en, but) => {
		expect(keysOf(texts.filter((t) => ja.test(t.ja) || en.test(t.en)))).toEqual(but);
	});

	it('says in one way that a gap is no statement', () => {
		for (const { key, en, ja } of texts) {
			if (/does not mean (that )?(there is )?none/i.test(en)) expect(en, key).toContain(statesEn.notNone);
			if (/という意味ではありません/.test(ja) && ja !== statesJa.nothingFound) expect(ja, key).toContain(statesJa.notNone);
		}
	});

	it('calls a limit a stack or what a player can hold only where that was seen, was read from the program or is open', () => {
		const said = texts.filter((t) => /\bstack\b|player can (hold|own|carry)/i.test(t.en) || /スタック|所持でき/.test(t.ja));
		expect(keysOf(said)).toEqual([
			'item.limitDiffers.client',
			'item.limitDiffers.observed_meaning_differs',
			'item.limitOpen',
			'item.limitRead.holding_limit',
			'item.limitRead.one_stack',
			'item.limitSeen',
			// Behind the word "inferred", as something that was seen of another item.
			'listed.limits.holding_limit',
			'listed.limits.one_stack'
		]);
	});

	it('joins no verb ending to a noun form', () => {
		expect(keysOf(texts.filter((t) => /りった|りって/.test(t.ja)))).toEqual([]);
	});

	it('never calls something a candidate because it meets a condition', () => {
		// The one heading for rewards of which one gets some, and which is not given (coordinator, 2026-12-30).
		expect(keysOf(texts.filter((t) => t.ja.includes(statesJa.candidate) || /candidate|possibilit/i.test(t.en)))).toEqual([
			'possibleRewards',
			'systems.mark.candidate',
			'systems.state.candidate'
		]);
	});
});

describe('one thing has one word', () => {
	it('for levels, stages and gifts in Japanese', () => {
		expect(keysOf(texts.filter((t) => /贈り物|プレゼント|進行/.test(t.ja)))).toEqual([]);
		// A stage is a part of a quest. The levels of a person, a guild or a festival are レベル.
		for (const { key, en, ja } of texts) {
			if (ja.includes('段階')) expect(en, key).toMatch(/\bstages?\b|\bsteps of the guidance\b/i);
			if (/\blevels?\b/i.test(en)) expect(ja, key).toContain('レベル');
		}
	});
});
