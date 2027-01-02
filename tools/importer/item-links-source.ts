/** Sources and uses of items and stations of recipes in a product export. PRIVATE like `source.ts`. */
import { CHOICE_LISTS, DYED, SOURCE_KINDS, USE_LINK_KINDS } from '../../src/lib/contracts/item-links.ts';
import { MATCHES } from '../../src/lib/contracts/web.ts';
import { claimed, itemRef, referenceState, thing } from './claim-source.ts';
import { count, id, list, nullable, object, oneOf, optional, type Decoded } from './decode.ts';

const way = <Kind extends string>(kinds: readonly Kind[]) =>
	object({
		kind: oneOf(kinds),
		/** Which of the other fields it has depends on what it names. */
		item_id: optional(nullable(id)),
		character_id: optional(nullable(id)),
		target_id: optional(nullable(id)),
		progression_id: optional(nullable(id)),
		quest_id: optional(nullable(id)),
		level: optional(count),
		list: optional(oneOf(CHOICE_LISTS)),
		reference_state: optional(nullable(referenceState)),
		choice: optional(thing.choice),
		tag_refs: optional(thing.tag_refs),
		match: optional(oneOf(MATCHES)),
		colours: optional(oneOf(DYED)),
		quantity: optional(count),
		config_item_count: optional(count),
		items_in_package: optional(count),
		times: optional(count)
	});
const ways = <Kind extends string>(kinds: readonly Kind[]) =>
	optional(nullable(list(claimed({ config_items: count, ways: nullable(list(way(kinds))) }))));

export const itemLinks = { sources: ways(SOURCE_KINDS), uses: ways(USE_LINK_KINDS) };
export const recipeStations = {
	stations: optional(nullable(list(claimed({ config_items: count, stations: nullable(list(itemRef)) }))))
};

type Of<S> = { [K in keyof S]: Decoded<S[K]> };
export type ItemLinksSource = Partial<Of<typeof itemLinks>>;
export type RecipeStationsSource = Partial<Of<typeof recipeStations>>;
