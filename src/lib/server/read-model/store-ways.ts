/** `isStandIn` for the store: of the way `a.value` of the item `e`. */
export const STAND_IN = `(((e.payload ->> 'kind') is not distinct from 'quest' and a.value ? 'anyShop') or a.value ? 'noShopOfKind')`;
/** The ways of the item `e` that `methodsOf` takes, as `a.value`. */
export const WAYS = `(
	select a.value from jsonb_array_elements(e.payload -> 'acquisition') a (value)
	where not ${STAND_IN} and (a.value ->> 'gives') is distinct from 'recipe'
) a (value)`;
