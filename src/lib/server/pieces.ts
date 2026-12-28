import type { DyeCondition } from '../contracts/details.ts';
import type { Dyed, PieceIndex } from '../contracts/pieces.ts';
import { ACQUISITION_METHODS, type LabelRef } from '../contracts/web.ts';
import type { Locale } from '../contracts/locales.ts';
import type { PageSource } from './read-model/source.ts';

/** More than a game has. */
const ALL = 1_000_000;

const labelOf = (label: LabelRef) => ('label' in label ? label.label : null);
/**
 * A dye with these labels has what the condition asks for. null: a part of the condition is not known or it asks for
 * nothing, so nobody can say.
 */
export function meets({ tags }: DyeCondition, labels: ReadonlySet<number>): boolean | null {
	if (tags.length === 0 || tags.some((t) => labelOf(t) === null)) return null;
	const has = (role: string) => tags.filter((t) => t.role === role).map((t) => labels.has(labelOf(t)!));
	const any = has('any');
	return has('all').every(Boolean) && (any.length === 0 || any.some(Boolean)) && !has('no').some(Boolean);
}

/** How the things of a board can be had and which dyes they take, for all items whose name is for readers. */
export async function readPieces(source: PageSource, locale: Locale): Promise<PieceIndex> {
	const { ids, notShown } = await source.names({ type: 'item' }, locale, 0, ALL);
	const hidden = new Set(notShown);
	const shown = new Set(ids.filter((id) => !hidden.has(id)));
	const refs = [...shown].map((id) => ({ type: 'item' as const, id }));
	const ways = new Map((await source.resultFacts(refs)).map((f) => [f.ref.id, f.methods.map((m) => ACQUISITION_METHODS.indexOf(m)).sort((a, b) => a - b)]));

	const recipes = await source.things('recipe');
	const makes = new Map<string, string>();
	for (const { ref, output } of await source.facts(recipes.map(({ id }) => ({ type: 'recipe', id }))))
		if (output && output !== 'not_shown' && Number(ref.id) < Number(makes.get(output.id) ?? Infinity)) makes.set(output.id, ref.id);

	const { rows } = await source.systemItems('dye', 0, ALL);
	const dyes = new Map<string, Set<number>>();
	for (const { id, systems } of rows)
		for (const { dyeing } of systems.dye ?? []) {
			if (!dyeing.value?.dye || !shown.has(id)) continue;
			const labels = dyes.get(id) ?? new Set();
			for (const label of dyeing.value.dye) if (labelOf(label) !== null) labels.add(labelOf(label)!);
			dyes.set(id, labels);
		}
	const lists: string[][] = [];
	const known = new Map<string, number>();
	const listOf = (condition: DyeCondition): number => {
		const key = JSON.stringify(condition);
		if (!known.has(key)) {
			const named = new Set(condition.things.flatMap((t) => (t.state === 'resolved' ? t.ref.id : [])));
			known.set(key, lists.push([...dyes].filter(([id, labels]) => named.has(id) || meets(condition, labels) === true).map(([id]) => id)) - 1);
		}
		return known.get(key)!;
	};
	const dyed = new Map<string, Dyed[]>();
	for (const { id, systems } of rows) {
		const places = new Map<string, Set<number>>();
		const take = (place: string, conditions: DyeCondition[]) => {
			for (const c of conditions) places.set(place, (places.get(place) ?? new Set()).add(listOf(c)));
		};
		for (const { dyeing } of systems.dye ?? []) {
			take('item', dyeing.value?.accepts ?? []);
			take('accent', dyeing.value?.accent ?? []);
			for (const { part, accepts } of dyeing.value?.parts ?? []) take(`part-${part}`, accepts);
		}
		if (places.size > 0) dyed.set(id, [...places].map(([place, any]) => [place, [...any]]));
	}
	return {
		methods: ACQUISITION_METHODS,
		items: Object.fromEntries(
			[...shown].map((id) => [id, { ways: ways.get(id) ?? [], ...(makes.has(id) && { recipe: makes.get(id)! }), ...(dyed.has(id) && { dyed: dyed.get(id)! }) }])
		),
		dyes: lists
	};
}
