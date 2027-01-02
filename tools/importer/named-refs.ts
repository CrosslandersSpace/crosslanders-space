/**
 * Who gives a quest, what its objectives name, who speaks in its texts, and whose progression it is by the settings
 * for gifts. Later exports have these references beside older fields that say a part of the same.
 */
import type { Speaker } from '../../src/lib/contracts/details.ts';
import type { EntityType, LabelRef, Target } from '../../src/lib/contracts/web.ts';
import { flag, id, key, list, nullable, object, oneOf, optional, type Decoder } from './decode.ts';
import { Rejected, type Problems } from './problems.ts';

const TYPES = ['character', 'item', 'quest'] as const;
const DATASET = { character: 'characters', item: 'items', quest: 'quests' } as const;

export const namedRefFields = {
	/** null: nothing is known about it. */
	type: nullable(oneOf(TYPES)),
	/** `not_recorded` is not among them: it holds the package. */
	reference_state: oneOf(['resolved', 'no_text', 'unavailable', 'unresolved']),
	ref: nullable(object({ dataset: key, id, field: oneOf(['name']) })),
	/** Which one it is, if no language has a name for it. */
	target_ref: optional(object({ dataset: key, id }))
};
const namedRef = object(namedRefFields);
export type NamedRef = ReturnType<typeof namedRef>;

/** null in the place of a list: the export was made without reading it, which is not the same as an empty list. */
const read =
	<T>(inner: Decoder<T[]>): Decoder<T[] | undefined> =>
	(v, at, ctx) => {
		if (v !== null) return inner(v, at, ctx);
		ctx.problems.hold('not_recorded', at);
		return undefined;
	};

/** All of them are absent in older exports. */
export const giverRef = optional(nullable(namedRef));
export const namedRefs = optional(read(list(namedRef)));
/** `labels`: the texts of the game that name the speaker in the dialogue, each with whether it is the name of the record. */
const speakerRef = object({
	...namedRefFields,
	labels: optional(list(object({ ref: object({ dataset: oneOf(['speakers']), id: key, field: oneOf(['text']) }), same_key_as_name: flag })))
});
type SpeakerRef = ReturnType<typeof speakerRef>;
export const speakerRefs = optional(read(list(speakerRef)));
export const targetRefs = optional(read(list(object({ ...namedRefFields, slot: oneOf(['character', 'target']), relation: oneOf(['is', 'one_of']) }))));
type TargetRefs = ReturnType<typeof targetRefs>;

type ById = (state: 'resolved' | 'unavailable' | 'unresolved', id: number | null, named: boolean, where: string, ...allowed: EntityType[]) => Target;

/** What this file needs of `project.ts`: `byId` checks that a state and an ID agree and that the package has the record. */
export function namedReader(byId: ById, problems: Problems, wordOf: (speaker: string) => LabelRef) {
	const target = ({ type, reference_state: state, ref, target_ref: nameless }: NamedRef, where: string, ...allowed: EntityType[]): Target => {
		if ((state === 'resolved') !== (ref !== null) || (state === 'no_text') !== (nameless !== undefined))
			throw new Rejected('reference_contradicts_its_state', where);
		const found = ref ?? nameless;
		if (!found) return byId(state === 'unavailable' ? state : 'unresolved', null, true, where);
		if (type === null || DATASET[type as keyof typeof DATASET] !== found.dataset) throw new Rejected('reference_contradicts_its_state', where);
		return byId('resolved', found.id, true, where, ...allowed);
	};
	const same = (a: Target, b: Target) => a.state === 'resolved' && b.state === 'resolved' && a.ref.type === b.ref.type && a.ref.id === b.ref.id;
	/**
	 * One fact from two fields. The later one can know more: an older field means only one type and has no ID for
	 * another. If they name different things, a person has to decide, so the package is held.
	 */
	const agreed = (older: Target, later: Target | null, where: string): Target => {
		if (older.state === 'resolved' ? later !== null && same(older, later) : (older.state === 'not_given') === (later === null)) return later ?? older;
		problems.hold('references_disagree', where);
		return older;
	};

	return {
		giver(older: Target, ref: NamedRef | null | undefined): Target {
			const where = 'quests[].giver_ref';
			return ref === undefined ? older : agreed(older, ref && target(ref, where, 'character', 'item'), where);
		},
		/** `needed`: the quests that completing this stage refers to; null: not stated. */
		objective(older: Target, refs: TargetRefs, needed: Target[] | null): Target {
			const where = 'quests[].objectives[].target_refs[]';
			// A progression is no such reference.
			if (refs === undefined || (refs.length === 0 && older.state === 'resolved' && older.ref.type === 'progression')) return older;
			const [first, ...more] = refs.filter((r) => r.relation === 'is');
			if (more.length > 0 || refs.some((r) => r.relation === 'one_of')) problems.warn('objective_names_more', where);
			if (!first) return refs.length === 0 ? agreed(older, null, where) : older;
			const later = target(first, where, ...TYPES);
			if (older.state !== 'not_given') return agreed(older, later, where);
			// Older fields have no place for a quest. It stands in the conditions of the stage too.
			if (needed && later.state === 'resolved' && later.ref.type === 'quest' && !needed.some((n) => same(n, later))) problems.hold('references_disagree', where);
			return later;
		},
		/** Whom a line of a dialogue is by. */
		speaker: (ref: NamedRef): Target => target(ref, 'dialogues[].speakers[]', 'character', 'item'),
		/** Each once; one that is not known stays an entry of its own. */
		speakers: (refs: SpeakerRef[] | undefined) => {
			const where = 'quests[].speaker_refs[]';
			const all = refs?.map((r) => ({
				target: target(r, where, 'character', 'item'),
				// The name of the record is shown for it already.
				words: (r.labels ?? []).filter((l) => !l.same_key_as_name).map((l) => l.ref.id)
			}));
			return all?.flatMap(({ target: t, words }, i): Speaker[] => {
				const others = t.state === 'resolved' ? all.filter((o) => same(o.target, t)) : [];
				if (others.length > 0 && others[0] !== all[i]) return [];
				const own = [...new Set([...words, ...others.flatMap((o) => o.words)])];
				return [{ ...t, ...(own.length > 0 && { words: own.map(wordOf) }) }];
			});
		},
		holders: (refs: NamedRef[] | undefined, character: { state: string } | Target) => {
			const where = 'progressions[].holder_refs[]';
			const holders = refs?.map((r) => target(r, where, 'character', 'item'));
			const people = holders?.filter((h) => h.state === 'resolved' && h.ref.type === 'character') ?? [];
			// Not the same statement, so both can be shown; but somebody should know.
			if ('ref' in character && people.length > 0 && !people.some((p) => same(p, character))) problems.warn('holder_is_another_person', where);
			return holders;
		}
	};
}
