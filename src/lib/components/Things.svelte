<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import Mention from './Mention.svelte';
	import Slots from './Slots.svelte';

	/** What one gives or gets: things by name stand beside each other with their pictures. What only applies sometimes, or is any of a group, needs its words. */
	let { slots, page }: { slots: Slot[]; page: PageContext } = $props();
	const pictureOf = pictures();
	const isThing = (s: Slot) => s.kind === 'target' && !s.conditional && !s.tags?.length;
	const things = $derived(slots.flatMap((s) => (s.kind === 'target' && isThing(s) ? [s] : [])));
	const others = $derived(slots.filter((s) => !isThing(s)));
</script>

{#if things.length > 0}
	<p class="things">{#each things as { target, quantity }, i (i)}<Mention {target} picture={pictureOf(target)} amount={quantity.state === 'given' ? quantityText(quantity, page.m) : ''} {page} />{#if quantity.state !== 'given'}<small>{page.m.quantityUnknown}</small>{/if}{/each}</p>
{/if}
{#if others.length > 0}<Slots slots={others} pictured {page} />{/if}

<style>
	.things {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		position: relative;
	}
	/* The name of each stands above the row from its beginning, so that the last one does not stick out of the box. */
	.things > :global(a) {
		position: static;
	}
</style>
