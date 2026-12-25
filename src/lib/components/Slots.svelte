<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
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
		</li>
	{/each}
</ul>
