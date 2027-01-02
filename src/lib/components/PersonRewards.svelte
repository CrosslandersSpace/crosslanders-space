<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import GroupOf from './GroupOf.svelte';
	import Mention from './Mention.svelte';

	/** Things that one gets, as pictures with their number. */
	let { slots, small, page }: { slots: Slot[]; small: Record<string, Picture>; page: PageContext } = $props();
	const amountOf = (s: Slot) => (s.quantity.state === 'given' ? quantityText(s.quantity, page.m) : '');
</script>

{#each slots as s, i (i)}
	{#if s.kind === 'target'}<Mention target={s.target} amount={amountOf(s)} picture={s.target.state === 'resolved' ? small[s.target.ref.id] : undefined} {page} />
	{:else}<GroupOf slot={s} {small} amount={amountOf(s)} {page} />{/if}
{/each}
