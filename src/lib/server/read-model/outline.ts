import { plainKey } from '../../contracts/search-key.ts';
import { ACTIVITY_PARTS } from '../../contracts/recorded.ts';
import type { EntityRef, LabelRef, Slot, Target, WebEntity, WebProjection, WebQuest } from '../../contracts/web.ts';
import { GROUPS, NO_TEXT, type Deal, type EmoteKind, type FilteredList, type Group, type Mark } from '../../filters.ts';

/*
 * What a list can be narrowed by: for each record its marks, and which records name a thing. Here it is
 * told from the projection; `store-outline.ts` asks the store for the same.
 */

/** A mark as the data has it. Its key follows from its name, because the number of a label is not stable. */
export type RawMark = { group: Group } & ({ label: number; nameless: boolean } | { questKind: WebQuest['questKind'] } | { word: string } | { ref: EntityRef });
export type RawRow = { id: string; marks: RawMark[] };
/** In the order of the export. */
export type OutlineRow = { id: string; marks: Mark[] };

/** Which records name which things. `shop_…`: the ID is the position of the shop. */
export const RELATIONS = [
	'recipe_material',
	'gift_liked',
	'gift_disliked',
	'errand_reward',
	'errand_goal',
	'quest_goal',
	'quest_unlock',
	'shop_merchant',
	'shop_offer',
	'shop_cost',
	'building_material',
	'offering_recipient',
	'tournament_reward'
] as const;
export type Relation = (typeof RELATIONS)[number];
/** `named`: the record names one of the things itself. Else one of them only meets a condition of it. */
export type Holder = { id: string; named: boolean };
export type Held = Holder & { thing: string };

/** One order for all sources: that of the groups, then of the keys. */
export const byGroup = (a: Mark, b: Mark) =>
	GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** A quest that is in an errand list. */
export const isErrand = (e: WebEntity | undefined): e is WebQuest & { errandGroup: LabelRef } =>
	e?.type === 'quest' && e.errandGroup !== null && e.errandGroup.state !== 'not_given';

/**
 * Keys for labels without a name, by `<group>|<label>`. Their numbers are good for one release only, so the lowest ID
 * that has the label stands in the address. Two of one group with the same lowest ID are told apart by a number.
 */
export function namelessKeys(uses: { group: string; label: number; id: string }[]): Map<string, string> {
	const lowest = new Map<string, { group: string; label: number; id: string }>();
	for (const use of uses) {
		const key = `${use.group}|${use.label}`;
		const known = lowest.get(key);
		if (!known || Number(use.id) < Number(known.id)) lowest.set(key, use);
	}
	const keys = new Map<string, string>();
	for (const alike of Map.groupBy(lowest.entries(), ([, { group, id }]) => `${group}:~${id}`))
		alike[1]
			.sort(([, a], [, b]) => a.label - b.label)
			.forEach(([key], i) => keys.set(key, alike[0] + (i > 0 ? `.${i + 1}` : '')));
	return keys;
}

/** `texts`: the labels in English, or in another language if there is no English. */
export function outlineOf(rows: RawRow[], texts: { label: number; text: string }[]): OutlineRow[] {
	const slugs = new Map(texts.map(({ label, text }) => [label, plainKey(text).replaceAll(' ', '-')]));
	const unnamed = namelessKeys(
		rows.flatMap(({ id, marks }) => marks.flatMap((k) => ('label' in k && k.nameless ? { group: k.group, label: k.label, id } : [])))
	);
	const markOf = (raw: RawMark): Mark => {
		const { group } = raw;
		if ('label' in raw && raw.nameless)
			return { key: unnamed.get(`${group}|${raw.label}`)!, group, name: { state: 'no_text', label: raw.label } };
		if ('label' in raw) {
			const slug = slugs.get(raw.label);
			// No word in any language: these stay one condition, because their numbers are not stable. No slug has a `_`.
			return slug ? { key: `${group}:${slug}`, group, name: { state: 'resolved', label: raw.label } } : { key: `${group}:${NO_TEXT}`, group, word: NO_TEXT };
		}
		if ('questKind' in raw) return { key: `${group}:${raw.questKind}`, group, questKind: raw.questKind };
		if ('word' in raw) return { key: `${group}:${raw.word}`, group, word: raw.word };
		return { key: `${group}:${raw.ref.id}`, group, ref: { type: raw.ref.type, id: raw.ref.id } };
	};
	return rows.map(({ id, marks }) => {
		const found = marks.map(markOf);
		return { id, marks: found.filter((k, i) => found.findIndex((o) => o.key === k.key) === i).sort(byGroup) };
	});
}
export const labelsIn = (rows: RawRow[]) =>
	[...new Set(rows.flatMap((r) => r.marks.flatMap((k) => ('label' in k ? k.label : []))))].sort((a, b) => a - b);

/** That a thing has no name is a condition too: a label of its own if it has a number, else one for all of them. */
const labels = (group: Group, refs: LabelRef[]): RawMark[] =>
	refs.flatMap((l): RawMark[] => ('label' in l ? [{ group, label: l.label, nameless: l.state === 'no_text' }] : l.state === 'no_text' ? [{ group, word: NO_TEXT }] : []));
const refs = (group: Group, targets: Target[]): RawMark[] => targets.flatMap((t) => (t.state === 'resolved' ? { group, ref: t.ref } : []));

const words = (group: Group, all: string[]): RawMark[] => all.flatMap((word) => (word === 'unknown' ? [] : { group, word }));

const emoteKind = (word: EmoteKind): RawMark => ({ group: 'emote_kind', word });

/** The marks of every record of a list, from the projection. */
export function rawRows(list: FilteredList, { entities, shops }: Pick<WebProjection, 'entities' | 'shops'>): RawRow[] {
	if (list === 'shops') return shops.map((_, i) => ({ id: String(i), marks: [] }));
	const byId = new Map(entities.map((e) => [e.id, e]));
	const givers = new Set(entities.flatMap((e) => (e.type === 'quest' && e.giver.state === 'resolved' ? e.giver.ref.id : [])));
	const merchants = new Set(shops.flatMap((s) => (s.merchant.state === 'resolved' ? s.merchant.ref.id : [])));
	const marksOf = (e: WebEntity): RawMark[] | null => {
		if (list === 'recipes' && e.type === 'recipe') {
			const product = e.output.state === 'resolved' ? byId.get(e.output.ref.id) : undefined;
			return [
				...(product?.type === 'item' ? product.classification.flatMap((c) => labels(c.kind, [c.label])) : []),
				...refs('station', e.options.map((o) => o.station))
			];
		}
		if (list === 'people' && e.type === 'character') {
			const roles = {
				gifts: (e.gifts ?? []).length > 0,
				levels: e.progressions.length > 0,
				quests: givers.has(e.id),
				shop: merchants.has(e.id)
			};
			return Object.entries(roles).flatMap(([word, has]) => (has ? { group: 'role', word } : []));
		}
		if (list === 'errands' && isErrand(e))
			return [
				...labels('errand_list', [e.errandGroup]),
				{ group: 'quest_kind', questKind: e.questKind },
				...e.objectives.map((o): RawMark => ({ group: 'goal', word: o.kind }))
			];
		if (list === 'resources' && e.type === 'item' && e.systems?.resource)
			return e.systems.resource.flatMap((r) => [
				...(r.classes.value ?? []).flatMap((c) => (c.group === 'unknown' ? [] : labels(c.group, [c]))),
				...labels('season', r.season?.value ?? []),
				...labels('rarity', r.rarity?.value ?? [])
			]);
		if (list === 'harvest' && e.type === 'item' && e.systems?.harvestSource)
			return refs('tool', e.systems.harvestSource.flatMap((h) => h.tool.value ?? []));
		if (list === 'goods' && e.type === 'item') {
			const paid = e.uses.filter((u) => u.use === 'buy');
			const deals: Record<Deal, boolean> = {
				buy: e.acquisition.some((a) => a.method === 'buy'),
				sell: e.sell.length > 0,
				exchange: paid.some((u) => u.match !== 'tags'),
				exchange_condition: paid.some((u) => u.match === 'tags')
			};
			const stated = Object.entries(deals).flatMap(([word, has]) => (has ? word : []));
			return stated.length > 0 ? [...words('deal', stated), ...words('method', [...new Set(e.acquisition.map((a) => a.method))])] : null;
		}
		if (list === 'sales' && e.type === 'item' && e.sell.length > 0)
			return refs('gives', e.sell.flat().flatMap((s) => (s.kind === 'target' ? s.target : [])));
		const systems = e.type === 'item' ? e.systems : undefined;
		if (list === 'buildings' && e.type === 'item' && systems?.building) return e.classification.flatMap((c) => labels(c.kind, [c.label]));
		if (list === 'offerings' && systems?.offering)
			return words('recipient_kind', systems.offering.flatMap((o) => o.recipients.value?.kinds ?? []));
		if (list === 'emotes' && systems?.emote)
			return [
				...words('method', systems.emote.flatMap((g) => (g.acquisition?.value ?? []).map((w) => w.method))),
				...systems.emote.flatMap(({ motion }) => [
					...((motion?.persons ?? 0) > 1 ? [emoteKind('several')] : []),
					...(motion?.music ? [emoteKind('music')] : [])
				])
			];
		if (list === 'tutorials' && e.type === 'tutorial')
			return words('input', (e.texts.value ?? []).flatMap((s) => s.messages.flatMap((t) => t.inputs)));
		if (list === 'events' && e.type === 'announcement' && e.activity) {
			const { activity } = e;
			return words('event_part', ACTIVITY_PARTS.filter((part) => activity[part]?.value != null));
		}
		if ((list === 'tournaments' && e.type === 'tournament') || (list === 'landmarks' && e.type === 'landmark')) return [];
		return null;
	};
	return entities.flatMap((e) => {
		const marks = marksOf(e);
		return marks ? [{ id: e.id, marks }] : [];
	});
}

type Named = [Target | { state: string }, boolean][];
const inSlots = (slots: Slot[]): Named =>
	slots.flatMap((s): Named =>
		s.kind === 'target' ? [[s.target, true]] : s.kind === 'choice' ? (s.items ?? []).map((t) => [t, true]) : (s.matches ?? []).map((t) => [t, false])
	);
function namedBy(relation: Relation, e: WebEntity): Named {
	if (relation === 'recipe_material') return e.type === 'recipe' ? inSlots(e.options.flatMap((o) => o.costs)) : [];
	if (relation === 'errand_reward') return isErrand(e) ? inSlots(e.rewards.flat()) : [];
	if (relation === 'quest_unlock') return e.type === 'quest' ? (e.recipeUnlocks?.value ?? []).map((u): Named[number] => [u.item, true]) : [];
	if (relation === 'errand_goal' || relation === 'quest_goal')
		return e.type === 'quest' && (relation === 'quest_goal' || isErrand(e))
			? e.objectives.flatMap((o): Named => [
					[o.target, true],
					...(o.things ?? []).flatMap((t): Named => ('target' in t ? [[t.target, true]] : [])),
					...(o.named ?? []).flatMap((n): Named => (n.as === 'counterpart' ? [[n.target, true]] : [])),
					...(o.targetMatches ?? []).map((t): Named[number] => [t, false])
				])
			: [];
	if (relation === 'building_material')
		return e.type === 'item' ? (e.systems?.building ?? []).flatMap((b) => inSlots((b.materials?.value ?? []).flat())) : [];
	if (relation === 'offering_recipient')
		return e.type === 'item' ? (e.systems?.offering ?? []).flatMap((o) => (o.recipients.value?.recipients ?? []).flatMap((t): Named => ('ref' in t && t.ref.type === 'character' ? [[t, true]] : []))) : [];
	if (relation === 'tournament_reward')
		return e.type === 'tournament' ? inSlots((e.rewards.value ?? []).flatMap((p) => p.rewards ?? [])) : [];
	if (relation !== 'gift_liked' && relation !== 'gift_disliked') return [];
	return (e.type === 'character' ? (e.gifts ?? []) : [])
		.filter((g) => (g.preference === 'dislike') === (relation === 'gift_disliked'))
		.flatMap((g): Named => [...g.direct.map((t): Named[number] => [t, true]), ...g.candidates.map((t): Named[number] => [t, false])]);
}

/** Which records name one of these things, once for each of them, from the projection. */
export function heldIn(relation: Relation, wanted: string[], { entities, shops }: Pick<WebProjection, 'entities' | 'shops'>): Held[] {
	const ids = new Set(wanted);
	const rows: [string, Named][] = relation.startsWith('shop_')
		? shops.map((s, i) => [
				String(i),
				relation === 'shop_merchant'
					? [[s.merchant, true]]
					: relation === 'shop_offer'
						? s.stock.map((o) => [o.target, true])
						: inSlots(s.stock.flatMap((o) => o.costs))
			])
		: entities.map((e) => [e.id, namedBy(relation, e)]);
	return rows.flatMap(([id, named]) => {
		const hits = new Map<string, boolean>();
		for (const [t, direct] of named) if ('ref' in t && ids.has(t.ref.id)) hits.set(t.ref.id, direct || (hits.get(t.ref.id) ?? false));
		return [...hits].map(([thing, direct]) => ({ thing, id, named: direct }));
	});
}
export const holdersIn = (...of: Parameters<typeof heldIn>): Holder[] =>
	[...Map.groupBy(heldIn(...of), (h) => h.id)].map(([id, all]) => ({ id, named: all.some((h) => h.named) }));
