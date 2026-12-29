<script lang="ts">
	import type { Claim } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import { waysTo, type Way } from '../songs/ways.ts';
	import ClaimState from './ClaimState.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What somebody wants to know before buying a song. */
	let { ways, condition = [], page }: { ways: Way[]; condition?: Claim<unknown>[]; page: PageContext } = $props();
	const m = $derived(page.m.songs);
	const known = $derived(waysTo(ways));
	const prices = $derived(known.prices);
	const lines = $derived(known.others);
</script>

{#each prices as { costs, via }, i (i)}
	<p class="part">{m.price}{#if via.state === 'resolved'}{` (${m.seller}: `}<TargetLink target={via} {page} />){/if}:</p>
	{#if costs}<Slots slots={costs} prefix="price-{i}" {page} />{:else}<p class="unknown">{page.m.unknown}</p>{/if}
	{#if via.state !== 'resolved'}<p class="note">{m.sellerUnknown}</p>{/if}
{:else}
	{#if ways.length > 0}<p>{m.noPrice}</p>{/if}
{/each}
{#if prices.length > 0}
	{#each condition as claim, i (i)}<p>{page.m.recorded.purchase}: <ClaimState {claim} {page} /></p>{/each}
{/if}
{#if lines.length > 0}
	<p class="part">{m.others}:</p>
	<ul>
		{#each lines as { method, via, level }, i (i)}
			<li>{page.m.method[method]}{#if via.state === 'resolved'}: <TargetLink target={via} {page} />{/if}{#if level !== null}{` (${page.m.level} ${level})`}{/if}</li>
		{/each}
	</ul>
{/if}
{#if ways.length === 0}<p class="unknown">{m.noWay}</p>{:else}<p class="note">{m.season}</p>{/if}

<style>
	li :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
</style>
