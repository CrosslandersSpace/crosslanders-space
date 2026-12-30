<script lang="ts">
	import type { WebShop } from '../contracts/web.ts';
	import { listMarks, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Offers whose price needs words: one of several things, or whatever meets a condition. `titled`: others stand above them. */
	let { offers, titled, page }: { offers: WebShop['stock']; titled: boolean; page: PageContext } = $props();
	const marks = $derived(listMarks(offers.map((o) => o.costs)));
</script>

{#if titled}<h2>{page.m.places.merchants.others}</h2>{/if}
<ul>
	{#each offers as offer, i (i)}
		<li>
			<TargetLink target={offer.target} {page} />
			<Digits text={quantityText(offer.quantity, page.m)} {page} />
			<p class="part">{page.m.costs}</p>
			<Slots slots={offer.costs} marks={marks[i]} prefix="price-list" {page} />
		</li>
	{/each}
</ul>
