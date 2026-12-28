<script lang="ts">
	import type { Claim } from '../contracts/systems.ts';
	import type { Acquisition } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What somebody wants to know before buying a song. `brief`: in a list, without what is said once for all of them. */
	let { ways, condition = [], brief = false, page }: { ways: Pick<Acquisition, 'method' | 'via' | 'level' | 'costs'>[]; condition?: Claim<unknown>[]; brief?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.songs);
	const bought = $derived(ways.filter((w) => w.method === 'buy'));
	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	/** The same price without a seller says nothing more where a seller is named with it. */
	const prices = $derived(bought.filter((w) => w.via.state === 'resolved' || !bought.some((o) => o.via.state === 'resolved' && same(o.costs, w.costs))));
	const others = $derived(ways.filter((w) => w.method !== 'buy'));
	/** A way without a name is said once. */
	const lines = $derived([...new Map(others.map((w) => [JSON.stringify([w.method, w.via.state === 'resolved' ? w.via.ref : null, w.level]), w])).values()]);
</script>

{#each prices as { costs, via }, i (i)}
	<p class="part">{m.price}{#if via.state === 'resolved'}{` (${m.seller}: `}<TargetLink target={via} {page} />){/if}:</p>
	{#if costs}<Slots slots={costs} prefix="price-{i}" {page} />{:else}<p class="unknown">{page.m.unknown}</p>{/if}
	{#if !brief && via.state !== 'resolved'}<p class="note">{m.sellerUnknown}</p>{/if}
{:else}
	{#if !brief && ways.length > 0}<p>{m.noPrice}</p>{/if}
{/each}
{#if !brief && prices.length > 0}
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
{#if ways.length === 0}<p class="unknown">{m.noWay}</p>{:else if !brief}<p class="note">{m.season}</p>{/if}
