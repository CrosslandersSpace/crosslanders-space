<script lang="ts">
	import type { EntityRef, Slot, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { costsOf } from '../prices.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import PersonGifts from './PersonGifts.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What one gets for a thing, as tiles. Each way to sell it is a tile of its own, so that nobody adds them up. */
	let { sales, small, page }: { sales: { ref: EntityRef; sell: Slot[][] }[]; small: Record<string, Picture>; page: PageContext } = $props();
	const ways = $derived(sales.flatMap(({ ref, sell }) => sell.map((slots) => ({ target: { state: 'resolved', ref } satisfies Target, slots, costs: costsOf(slots) }))));
	const others = $derived(ways.filter((w) => !w.costs));
</script>

<PersonGifts things={ways.flatMap(({ target, costs }) => (costs ? [{ target, price: { costs, quantity: { state: 'not_given' }, others: false } }] : []))} {small} all nameless {page} />
{#if others.length > 0}
	<ul>{#each others as { target, slots }, i (i)}<li><TargetLink {target} {page} /><Slots {slots} {page} /></li>{/each}</ul>
{/if}
