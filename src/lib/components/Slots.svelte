<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Matches from './Matches.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	let { slots, page }: { slots: Slot[]; page: PageContext } = $props();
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
			{quantityText(slot.quantity, page.m)}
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
