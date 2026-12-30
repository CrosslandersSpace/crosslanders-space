/** What a plant likes with some things that are so, and the way back from such a thing. */
import type { PlantLike, PlantLikes } from '../../src/lib/contracts/plant-likes.ts';
import type { Resolver } from './claims.ts';
import type { PlantLikesSource } from './plant-likes-source.ts';
import { Rejected } from './problems.ts';

type Item = PlantLikesSource & { id: number; acquisition: unknown[]; classification: { tag: string }[] };
type Like = NonNullable<PlantLikesSource['happiness']>[number]['likes'][number];
/** So many are shown. */
const FEW = 4;
/** Some of a list, from its beginning to its end: things beside each other are often nearly the same. */
export const spread = <T>(all: T[], n = FEW): T[] => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[Math.floor((i * all.length) / n)]!));

/** `isNamed`: a thing without a name is no example. */
export function plantLikesReader(items: Item[], resolver: Resolver, isNamed: (id: number) => boolean) {
	const where = 'items[].happiness[]';
	const tagsOf = new Map(items.map((i) => [i.id, new Set(i.labels ?? [])]));
	const plants = items.filter((i) => i.happiness?.length).sort((a, b) => a.id - b.id);
	const things = items.filter((i) => !i.happiness?.length).sort((a, b) => a.id - b.id);
	const fits = ({ tag_refs: refs }: Like, id: number) => {
		const has = tagsOf.get(id)!;
		const by = (role: string) => refs.filter((r) => r.role === role).map((r) => r.tag);
		// What cannot be read is met by nothing.
		if (refs.some((r) => r.tag === null)) return false;
		return by('all').every((t) => has.has(t!)) && (by('any').length === 0 || by('any').some((t) => has.has(t!))) && !by('no').some((t) => has.has(t!));
	};
	/** One that nobody can say how to get helps less. */
	const examples = (all: Item[]) => {
		const named = all.filter((i) => isNamed(i.id));
		const got = named.filter((i) => i.acquisition.length > 0);
		return spread(got.length > 0 ? got : named).map((i) => resolver.target('resolved', i.id, where, 'item'));
	};
	/** What all settings of a plant say. */
	const likesOf = (plant: Item): Like[] => {
		const [first, ...others] = plant.happiness!.map((h) => h.likes);
		return first!.filter((l) => others.every((o) => o.some((x) => JSON.stringify(x) === JSON.stringify(l))));
	};
	const likes = new Map(plants.map((p) => [p.id, likesOf(p)]));
	for (const l of [...likes.values()].flat()) if (l.points === 0 || l.tag_refs.length === 0) throw new Rejected('value_contradicts_its_state', where);

	const byLike = new Map<string, PlantLike>();
	const read = (l: Like) => {
		const word = JSON.stringify(l);
		if (!byLike.has(word))
			byLike.set(word, {
				tags: l.tag_refs.map((r) => ({ role: r.role, ...resolver.label(r.reference_state, r.tag, where) })),
				examples: examples(things.filter((i) => fits(l, i.id))),
				...(l.points < 0 && { disliked: true as const })
			});
		return byLike.get(word)!;
	};
	/** Many plants like the same, so each set of tags is asked for once. */
	const liking = Map.groupBy(plants.flatMap((plant) => likes.get(plant.id)!.filter((l) => l.points > 0).map((like) => ({ plant, like }))), ({ like }) => JSON.stringify(like.tag_refs));

	const classified = new Set(items.flatMap((i) => i.classification.map((c) => c.tag)));
	/** Tags that a plant likes and by which no list can be narrowed yet. */
	const unlisted = new Set([...likes.values()].flat().flatMap((l) => l.tag_refs).flatMap((r) => (r.reference_state === 'resolved' && r.tag !== null && !classified.has(r.tag) ? [r.tag] : [])));

	return {
		of(item: Item): PlantLikes {
			if (likes.has(item.id)) {
				const highest = new Set(item.happiness!.map((h) => h.highest));
				return { plant: { highest: highest.size === 1 ? [...highest][0]! : null, likes: likes.get(item.id)!.map(read) } };
			}
			const by = new Set([...liking.values()].flatMap((all) => (fits(all[0]!.like, item.id) ? all.map((a) => a.plant) : [])));
			return by.size > 0 ? { likedBy: { total: by.size, examples: examples([...by].sort((a, b) => a.id - b.id)) } } : {};
		},
		/** The categories that a thing gets by them: what it is good for as a decoration. */
		uses: (item: Item) => (item.labels ?? []).filter((t) => unlisted.has(t))
	};
}
