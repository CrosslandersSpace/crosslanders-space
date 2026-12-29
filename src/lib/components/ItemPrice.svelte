<script lang="ts">
	import { doubtMark } from '../claims.ts';
	import type { FirstFact } from '../item-brief.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Pieces from './Pieces.svelte';
	import WaySign from './WaySign.svelte';

	/** What a thing costs. It stands at the foot of the card, so it is in sight whatever else is read. */
	let { price, small, page }: { price: FirstFact; small: Record<string, Picture>; page: PageContext } = $props();
</script>

<div class="price">
	<WaySign of={price.key} words={price.title} />
	<div class="parts">
		<Pieces pieces={price.pieces} {small} more="#tab-{price.tab}" {page} />
		{#if price.mark && doubtMark(price.mark, page.m)}<a class="mark" href="#tab-about">{doubtMark(price.mark, page.m)}</a>{/if}
	</div>
</div>

<style>
	.price {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding-block: 0.2rem;
	}
	.parts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		min-width: 0;
	}
	.parts :global(b) {
		font-size: 1.125rem;
	}
	.mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-size: 0.8125rem;
		color: var(--quiet);
	}
</style>
