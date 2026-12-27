<script lang="ts">
	import { sameSureness } from '../claims.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';

	/** Tags of an item whose names say something about trading or playing together. A name is no proof. */
	let { item, page }: { item: ItemFacts; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	const between = $derived(page.m.search.between);
	const trade = $derived(item.tradeMarks ?? []);
	/** Settings that say the same thing have one line, and a different one stands beside it. */
	const tradeLines = $derived(
		trade
			.map(({ claim }) => ({ claim, words: (claim.value ?? []).map((mark) => m.tradeMark[mark]).join(between) }))
			.filter((l, i, all) => all.findIndex((o) => o.words === l.words && sameSureness(o.claim, l.claim)) === i)
	);
	const cooperation = $derived(item.cooperation ?? []);
</script>

{#if trade.length > 0 || cooperation.length > 0}
	<h2>{m.marks}</h2>
	{#if trade.length > 0}
		<p>
			{m.trade}: {#each tradeLines as { claim, words }, i (i)}{i > 0 ? ' / ' : ''}{words} {#if !tradeLines[i + 1] || !sameSureness(claim, tradeLines[i + 1]!.claim)}<ClaimState {claim} {page} />{/if}{/each}
		</p>
		<p class="note">{[...(tradeLines.length > 1 ? [m.tradeDiffers] : []), m.tradeOpen].join(page.m.systems.space)}</p>
	{/if}
	{#each cooperation as { claim }, i (i)}
		<p>{m.cooperation}: {claim.value ? m.cooperationMark[claim.value] : ''} <ClaimState {claim} {page} /></p>
	{/each}
{/if}
