<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText, timesBefore } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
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
			<Digits text={amount(slot)} {page} />
			<!-- The game files can list the same thing twice. It stays twice, and does not look like a mistake. -->
			{#if timesBefore(slots, i) > 0}{page.m.entryNumber(timesBefore(slots, i) + 1)}{/if}
			{#if slot.kind !== 'choice'}
				<Tags tags={slot.tags} inline matches={slot.kind === 'condition' ? slot.matches : undefined} {page} />
			{:else if slot.items}<Matches targets={slot.items} {page} />{/if}
		</li>
	{/each}
</ul>
