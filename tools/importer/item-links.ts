/** Sources and uses of items and stations of recipes: from source records to web records. Every field is written out here. */
import { NAMES_NOTHING, ONLY_CANDIDATES, OWN_COLOUR, type ItemLink, type ItemLinks, type RecipeStations } from '../../src/lib/contracts/item-links.ts';
import type { Claim } from '../../src/lib/contracts/systems.ts';
import type { EntityType } from '../../src/lib/contracts/web.ts';
import { claimReader, type Resolver } from './claims.ts';
import type { ItemLinksSource, RecipeStationsSource } from './item-links-source.ts';
import { Rejected } from './problems.ts';
import { later } from './recorded.ts';

type ClaimSource = NonNullable<NonNullable<ItemLinksSource['sources']> | NonNullable<ItemLinksSource['uses']>>[number];
type WaySource = NonNullable<ClaimSource['ways']>[number];

export function itemLinksReader({ problems, ...rest }: Resolver) {
	const resolver = { problems, ...rest };
	const { claim, neverConfirmed, given } = claimReader(resolver);
	const { target, label } = resolver;
	/** Settings that say the same need no line each. */
	const distinct = <T>(claims: Claim<T>[]) =>
		claims.filter((c, i) => claims.findIndex((o) => JSON.stringify(o) === JSON.stringify(c)) === i);

	const link = (w: WaySource, own: number, where: string): ItemLink => {
		const wrong = () => new Rejected('link_names_nothing_or_two_things', where);
		const isShop = w.kind === 'shop_section';
		const tags = (w.tag_refs ?? []).map((t) => ({ role: t.role, ...label(t.reference_state, t.tag, where, t.target_ref) }));
		const named = w.reference_state != null;
		const choice = w.choice ?? [];
		// The field that is there says what kind of thing it is, also when nothing is resolved.
		const fields = [w.item_id, w.character_id, w.target_id, w.progression_id, w.quest_id].filter((v) => v !== undefined);
		const id = fields[0] ?? null;
		if (fields.length > Number(named) || (w.target_id !== undefined) !== (isShop && named)) throw wrong();
		if ((w.progression_id !== undefined) !== (w.kind === 'level_opens') || (w.quest_id !== undefined) !== (w.kind === 'quest_of_its_gate')) throw wrong();
		if ((w.level !== undefined) !== (w.kind === 'level_opens' || w.kind === 'house_level_opens') || w.level === 0) throw new Rejected('value_contradicts_its_state', where);
		if ((w.list !== undefined) !== (w.kind === 'chosen_from_list')) throw wrong();
		const allowed: EntityType[] = isShop ? ['character', 'item'] : w.kind === 'level_opens' ? ['progression'] : w.kind === 'quest_of_its_gate' ? ['quest'] : [w.character_id === undefined ? 'item' : 'character'];
		// One thing, or a number of entries, or a condition with a choice, tags or both; some name nothing.
		if (Number(named) + Number(w.config_item_count !== undefined || tags.length > 0 || choice.length > 0) !== Number(!NAMES_NOTHING.includes(w.kind))) throw wrong();
		for (const n of [w.quantity, w.config_item_count, w.times]) if (n === 0) throw new Rejected('link_counts_nothing', where);
		// A thing and what it unlocks can share an ID. A link to the page that one is on would say nothing.
		if (w.kind === 'unlocks' && w.item_id === own && target(w.reference_state!, own, where, 'item').state === 'resolved') return { kind: OWN_COLOUR };
		return {
			kind: w.kind,
			...(named && { target: target(w.reference_state!, id, where, ...allowed) }),
			...(choice.length > 0 && { choice: choice.map((c) => target(c.reference_state, c.item_id, where, 'item')) }),
			...(tags.length > 0 && { tags }),
			...(w.items_in_package !== undefined && { published: w.items_in_package }),
			...(w.config_item_count !== undefined && { entries: w.config_item_count }),
			...(w.match === 'tags' && { byCondition: true as const }),
			...(w.quantity !== undefined && { quantity: w.quantity }),
			...(w.level !== undefined && { level: w.level }),
			...(w.list !== undefined && { list: w.list }),
			...(w.colours !== undefined && { colours: w.colours }),
			...(w.times !== undefined && w.times > 1 && { times: w.times })
		};
	};
	/** A way whose meaning is not proven, or that only a condition selects, needs a person to look at it when it is confirmed. */
	const isOpen = (w: WaySource) =>
		ONLY_CANDIDATES.includes(w.kind) || (w.match === 'tags' && (w.kind === 'acquire_recycle' || w.kind === 'acquire_collect'));
	const links = (all: ClaimSource[], own: number, where: string) =>
		distinct(
			all.map((c) => {
				if (c.ways?.some(isOpen)) neverConfirmed(c, where);
				return claim(c, [c.ways], where, () => {
					const ways = given(c.ways, where);
					if (ways.length === 0) throw new Rejected('value_contradicts_its_state', where);
					return ways.map((w) => link(w, own, where));
				});
			})
		);

	return {
		item: (own: number, raw: ItemLinksSource, known: Record<keyof ItemLinksSource, boolean>): ItemLinks => ({
			...later('moreSources', known.sources, raw.sources, (all) => links(all, own, 'items[].sources[]')),
			...later('moreUses', known.uses, raw.uses, (all) => links(all, own, 'items[].uses[]'))
		}),
		recipe: (raw: RecipeStationsSource, known: boolean): RecipeStations =>
			later('stations', known, raw.stations, (all) =>
				distinct(
					all.map((c) => {
						const where = 'recipes[].stations[]';
						neverConfirmed(c, where);
						return claim(c, [c.stations], where, () => {
							const stations = given(c.stations, where);
							if (stations.length === 0) throw new Rejected('value_contradicts_its_state', where);
							return stations.map((s) => target(s.reference_state, s.item_id, where, 'item'));
						});
					})
				)
			)
	};
}
