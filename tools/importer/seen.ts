/** What was seen in the running game: from the answers of the export to those of the pages. Every field is written out here. */
import type { InferredFact, SeenAnswer, SeenFact, SeenInGame, SeenValue } from '../../src/lib/contracts/seen.ts';
import type { EntityType, LabelRef } from '../../src/lib/contracts/web.ts';
import type { Resolver } from './claims.ts';
import { Rejected } from './problems.ts';
import { LIMIT_MEANINGS } from '../../src/lib/contracts/recorded.ts';
import { QUESTIONS, type InferredSource, type SeenSource } from './seen-source.ts';

/** The datasets whose records can have answers. */
export const SEEN_DATASETS = ['items', 'quests', 'recipes', 'collections', 'resources', 'landmarks', 'progressions', 'tournaments', 'offerings', 'guild_roles'] as const;

const SEEN_TYPES: EntityType[] = ['item', 'quest', 'recipe', 'collection', 'landmark', 'progression', 'tournament', 'guild_role'];

/** What each question can name beside its own record. */
const THINGS: Partial<Record<SeenSource['what'], EntityType[]>> = {
	same_speed_as: ['item'],
	offered_right_after: ['quest'],
	offered: ['character', 'progression'],
	shown_at_station: ['item'],
	is_there: ['character', 'item'],
	unlocked: ['item'],
	given: ['item'],
	sold_here: ['character']
};
/** What the record itself has where an entry points. undefined: no such place. */
export type OwnValue = (entry: SeenSource) => number | null | undefined;
type Context = {
	/** Of the record in messages: `items[]`. */
	where: string;
	/** For the questions about a part of a value. */
	own?: OwnValue;
	/** Of an item: how many settings it has. */
	settings?: number;
	/** Of an item: the texts about using it, by their key. */
	text?: (key: string) => LabelRef | undefined;
};
const PARTS = new Set<SeenSource['what']>([
	'footprint_width',
	'footprint_depth',
	'target_number',
	'shown_number',
	'learned_recipe',
	'reward_quantity',
	'awarded_quantity',
	'level_points',
	'points_added',
	'proposals_per_day',
	'stashes_per_day',
	'storage_deletes_per_day'
]);

/** `forReaders`: whether words may be shown as they are. */
export function seenReader({ target, typeOf, problems }: Resolver, forReaders: (words: string) => boolean) {
	const read = (entries: SeenSource[], { where: record, own, settings, text }: Context): SeenFact[] => {
		const where = `${record}.seen_in_game[]`;
		const wrong = () => new Rejected('value_contradicts_its_state', where);
		if (entries.length === 0) throw wrong();
		/** By question. Two things that are not published cannot be told apart, so each stays alone. */
		const facts = new Map<string, { fact: SeenFact; sure: boolean; differ: Set<string> }>();
		const known = new Set<string>();
		for (const [n, e] of entries.entries()) {
			const question = QUESTIONS[e.what];
			// Its word is news and holds the package.
			if (!question) continue;
			const { value, in_files: files, of_id: id, of_state: state, level, text_key: key } = e;
			const once = JSON.stringify({ ...e, records: null });
			if (
				known.has(once) ||
				e.records === 0 ||
				e.index.length !== (question.entry ?? 0) ||
				(state !== null) !== (question.of ?? false) ||
				(level !== null) !== (question.level ?? false) ||
				(key !== null && !question.text) ||
				(e.meaning === null) !== (e.what !== 'target_number')
			)
				throw wrong();
			known.add(once);

			const label = question.text ? (key === null ? { state: 'unavailable' as const } : text?.(key)) : undefined;
			if (question.text && !label) throw new Rejected('text_of_another_record', where);
			if (PARTS.has(e.what)) {
				const there = own?.(e);
				// What the number of an objective is for is open, so the export has it nowhere else.
				if (there === undefined || (e.what !== 'target_number' && e.what !== 'shown_number' && there !== files)) throw wrong();
			}

			// Its page has a place for each of its levels and for no other.
			if ((e.what === 'unlocked' || e.what === 'given') && own?.(e) === undefined) throw wrong();

			const valueOf = (raw: unknown): SeenValue => {
				if (e.what === 'learned_recipe') return { recipe: target(raw === null ? 'unavailable' : 'resolved', raw as number | null, where, 'recipe') };
				if (e.what !== 'stated_source') return raw as SeenValue;
				if (!forReaders(raw as string)) problems.hold('stated_words_not_for_readers', where);
				return { words: raw as string };
			};
			const answer: SeenAnswer = { value: valueOf(value), inFiles: files === null ? null : valueOf(files), state: e.state, reported: e.reported_on };

			const nameless = state === 'unavailable' || (question.text && key === null);
			// A recipe that is not in the package is null, on both sides.
			const hidden = nameless || (e.what === 'learned_recipe' && (value === null || files === null));
			const about = JSON.stringify([e.what, e.index, id, level, key, nameless ? n : null]);
			let one = facts.get(about);
			if (!one) {
				const fact: SeenFact = {
					what: e.what,
					...(question.entry && { place: e.index }),
					...(state !== null && { of: target(state, id, where, ...THINGS[e.what]!) }),
					...(level !== null && { level }),
					...(label && { text: label }),
					answers: []
				};
				facts.set(about, (one = { fact, sure: true, differ: new Set() }));
			}
			one.fact.answers.push(answer);
			if (settings !== undefined && e.records < settings) one.fact.partly = true;
			if (hidden) one.sure = false;
			one.differ.add(JSON.stringify(value));
		}
		for (const { fact, sure, differ } of facts.values())
			for (const { value, inFiles, state } of fact.answers) {
				const differs = inFiles !== null && JSON.stringify(inFiles) !== JSON.stringify(value);
				// Two settings of one item can have two answers without a conflict. What is not published cannot be compared here.
				if (sure && (differs ? state !== 'conflict' : state === 'conflict' && differ.size < 2)) throw wrong();
			}
		return [...facts.values()].map((f) => f.fact);
	};
	/** Absent, as in the export, where nobody reported anything. */
	const seen = (...lists: [SeenSource[] | undefined, Context][]): SeenInGame => {
		const all = lists.flatMap(([entries, context]) => (entries ? read(entries, context) : []));
		return all.length > 0 ? { seenInGame: all } : {};
	};
	/** Only answers that stand by themselves: nothing says which part, level or thing of this record another one would be about. */
	const inferred = (entries: InferredSource | undefined, where: string): Pick<SeenInGame, 'inferredFromGame'> => {
		const facts = (entries ?? []).flatMap(({ what: asked, value, meaning, seen_of_id: of }): InferredFact[] => {
			const limit = LIMIT_MEANINGS.find((known) => known === meaning);
			const question = Object.hasOwn(QUESTIONS, asked) ? QUESTIONS[asked as SeenSource['what']] : null;
			const alone = question && !question.entry && !question.of && !question.level && !question.text;
			const what = asked === 'value' && limit ? limit : alone && meaning === null ? (asked as SeenSource['what']) : null;
			if (what === null || (typeof value !== 'boolean' && typeof value !== 'number') || (limit && typeof value !== 'number')) {
				problems.warn('inference_not_shown', `${where}.inferred_from_game[]`);
				return [];
			}
			return [{ what, value, seenOf: of === null || typeOf(of) === undefined ? null : target('resolved', of, where, ...SEEN_TYPES) }];
		});
		return facts.length > 0 ? { inferredFromGame: facts } : {};
	};
	return Object.assign(seen, { inferred });
}
