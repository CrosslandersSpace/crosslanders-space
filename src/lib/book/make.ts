import type { BookClass, BookSource, TilePicture } from '../contracts/book.ts';
import type { Locale } from '../contracts/locales.ts';
import type { Acquisition, LabelRef, LabelRow, Slot, TextRow, WebEntity, WebItem } from '../contracts/web.ts';
import { isStandIn } from '../item-facts.ts';

/** `any`: something of a sort, of which the thing is one. */
export type BookCost = { id: string; amount: number; any?: true };
/** `others`: other offers ask for something else. */
export type BookPrice = { costs: BookCost[]; others?: true };
export const OTHER_WAYS = ['quest', 'reward', 'level'] as const;
export type BookRow = Omit<BookClass, 'rank' | 'rarity'> & {
	/** The numbers of labels of this release. */
	set?: number;
	grade?: number;
	/** As the game draws them: none on what is common. Without this nothing says how rare it is. */
	stars?: number;
	buy?: BookPrice;
	craft?: BookPrice;
	/** What its recipe costs. */
	learn?: BookPrice;
	/** The recipe that makes it. */
	recipe?: string;
	other?: (typeof OTHER_WAYS)[number][];
	emote?: true;
};
export type BookFile = {
	rows: BookRow[];
	faces: BookSource['faces'];
	tiles: BookSource['tiles'];
	/** The label of each style and size: the game has its own words for them. */
	styles: Record<string, number>;
	sizes: Record<string, number>;
	/** The labels of how rare things are, the most common first. */
	grades: number[];
};
export type Word = [text: string, lang?: Locale];
/** All that the book says in the words of the game. */
export type BookNames = { items: Record<string, Word>; labels: Record<string, Word> };

const costOf = (slot: Slot): BookCost | null => {
	if (slot.quantity.state !== 'given') return null;
	const amount = slot.quantity.value;
	if (slot.kind === 'target') return slot.target.state === 'resolved' ? { id: slot.target.ref.id, amount } : null;
	if (slot.kind !== 'condition') return null;
	const fitting = (slot.matches ?? []).flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []));
	return fitting[0] === undefined ? null : { id: fitting[0], amount, ...(fitting.length > 1 && { any: true as const }) };
};
/** The first offer that can be said in full. */
function priceOf(offers: Acquisition[]): BookPrice | undefined {
	const said = offers.flatMap(({ costs }) => {
		const all = (costs ?? []).map(costOf);
		return all.length > 0 && all.every((c) => c !== null) ? [all] : [];
	});
	const [first] = said;
	return first && { costs: first, ...(new Set(said.map((s) => JSON.stringify(s))).size > 1 && { others: true as const }) };
}
const numberOf = (label: LabelRef | undefined) => (label && 'label' in label ? label.label : undefined);
const OTHER = { quest_reward: 'quest', reward_table: 'reward', recipe_bundle: 'reward', level_reward: 'level', level_unlock: 'level' } as const;

export function bookOf(entities: WebEntity[], source: BookSource): BookFile {
	const items = new Map(entities.flatMap((e) => (e.type === 'item' ? [[e.id, e] as const] : [])));
	const makes = new Map<string, string>();
	for (const e of entities) {
		if (e.type !== 'recipe' || e.output.state !== 'resolved') continue;
		const { id } = e.output.ref;
		if (Number(e.id) < Number(makes.get(id) ?? Infinity)) makes.set(id, e.id);
	}
	const labelOf = (item: WebItem, kind: WebItem['classification'][number]['kind']) => numberOf(item.classification.find((c) => c.kind === kind)?.label);
	const [styles, sizes]: Record<string, number>[] = [{}, {}];
	const grades = new Map<number, number>();
	const there = source.items.filter((c) => items.has(c.id));
	const first = new Map<string, string>();
	const rows = there
		.map((c, at) => ({ c, at }))
		.sort((a, b) => (a.c.rank ?? 0) - (b.c.rank ?? 0) || a.at - b.at)
		.map(({ c: { of, ...all } }): BookRow => {
			const c = { ...all };
			// It has done its work.
			delete c.rank;
			delete c.rarity;
			const item = items.get(c.id)!;
			const [style, size, set, grade] = ([c.kind === 'fashion' ? 'clothing_style' : 'decor_style', 'decor_size', 'series', 'rarity'] as const).map((kind) => labelOf(item, kind));
			if (c.style && style !== undefined) styles![c.style] ??= style;
			if (c.size && size !== undefined) sizes![c.size] ??= size;
			if (all.rarity !== undefined && grade !== undefined) grades.set(grade, all.rarity);
			const offers = item.acquisition.filter((a) => a.method === 'buy');
			const buy = priceOf(offers.filter((a) => a.gives !== 'recipe' && !isStandIn(a, item.kind)));
			const learn = priceOf(offers.filter((a) => a.gives === 'recipe'));
			const craft = priceOf(item.acquisition.filter((a) => a.method === 'craft'));
			const other = [...new Set(item.acquisition.flatMap((a) => (a.method in OTHER ? [OTHER[a.method as keyof typeof OTHER]] : [])))];
			if (of !== undefined && !first.has(of)) first.set(of, c.id);
			return {
				...c,
				...(of !== undefined && { of: first.get(of)! }),
				...(set !== undefined && { set }),
				...(grade !== undefined && { grade }),
				...(all.rarity !== undefined && { stars: all.rarity - 1 }),
				...(buy && { buy }),
				...(craft && { craft }),
				...(learn && { learn }),
				...(makes.has(c.id) && { recipe: makes.get(c.id)! }),
				...(other.length > 0 && { other }),
				...(item.systems?.emote !== undefined && { emote: true as const })
			};
		});
	const faces = Object.fromEntries(Object.entries(source.faces).filter(([, id]) => items.has(id)));
	return { rows, faces, tiles: source.tiles, styles: styles!, sizes: sizes!, grades: [...grades].sort(([, a], [, b]) => a - b).map(([label]) => label) };
}
/** Every thing that the book shows: those of the lists, and what they are paid with. */
export const thingsIn = ({ rows }: Pick<BookFile, 'rows'>): Set<string> => new Set(rows.flatMap((r) => [r.id, ...[r.buy, r.craft, r.learn].flatMap((p) => (p?.costs ?? []).map((c) => c.id))]));

/** `first`: of each thing the row in the first language that has one, for a reader of this language. */
export function namesOf(book: BookFile, locale: Locale, first: { texts: TextRow[]; labels: LabelRow[] }): BookNames {
	const wanted = thingsIn(book);
	const labels = new Set<number>([...Object.values(book.styles), ...Object.values(book.sizes), ...book.rows.flatMap((r) => [r.set, r.grade].filter((l) => l !== undefined))]);
	const word = (text: string, lang: Locale): Word => (lang === locale ? [text] : [text, lang]);
	return {
		items: Object.fromEntries(first.texts.flatMap((t) => (t.ref.type === 'item' && t.field === 'name' && t.part === null && wanted.has(t.ref.id) ? [[t.ref.id, word(t.text, t.locale)]] : []))),
		labels: Object.fromEntries(first.labels.flatMap((l) => (labels.has(l.label) ? [[l.label, word(l.text, l.locale)]] : [])))
	};
}
export type { TilePicture };
