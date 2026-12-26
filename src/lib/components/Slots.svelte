<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Matches from './Matches.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `raw`: the numbers are those of the entries in the game files, not what a player gets. */
	let { slots, raw = false, page }: { slots: Slot[]; raw?: boolean; page: PageContext } = $props();
	const amount = ({ quantity }: Slot) =>
		raw && quantity.state === 'given' ? page.m.systems.raw(quantity.value) : quantityText(quantity, page.m);
</script>

<ul>
	{#each slots as slot, i (i)}
		<li>
			{#if slot.kind === 'target'}
				<TargetLink target={slot.target} {page} />
				{#if slot.conditional}({page.m.conditional}){/if}
			{:else}
				{slotText(slot, page.m)}
			{/if}
			{amount(slot)}
			{#if slot.kind === 'choice' && slot.items}<Matches targets={slot.items} {page} />{/if}
			{#if slot.kind !== 'choice'}
				<Tags
					tags={slot.tags}
					matches={slot.kind === 'condition' ? slot.matches : undefined}
					{page}
				/>
			{/if}
		</li>
	{/each}
</ul>
