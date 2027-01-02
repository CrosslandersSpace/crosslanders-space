<script lang="ts">
	import { sameSureness } from '../claims.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import type { SeenInGame } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import { hasChecked, seenOf } from '../seen.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Fold from './Fold.svelte';
	import SeenAnswers from './SeenAnswers.svelte';

	/** Tags of an item about trading or playing together. A name is no proof: what the program does with a tag stands beside it. */
	let { item, page }: { item: ItemFacts & SeenInGame; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	const between = $derived(page.m.search.between);
	const trade = $derived(item.tradeMarks ?? []);
	/** Settings that say the same thing have one line, and a different one stands beside it. */
	const tradeLines = $derived(
		trade
			.map(({ claim, giftMenu }) => ({
				claim,
				words: [(claim.value ?? []).map((mark) => m.tradeMark[mark]).join(between), giftMenu === undefined ? '' : m.giftMenu[giftMenu ? 'offered' : 'notOffered']].filter((w) => w !== '').join(' – ')
			}))
			.filter((l, i, all) => all.findIndex((o) => o.words === l.words && sameSureness(o.claim, l.claim)) === i)
	);
	/** What the program does was read for all of them, so only the rest stays open. */
	const giftsRead = $derived(trade.every((t) => t.giftMenu !== undefined));
	const cooperation = $derived(item.cooperation ?? []);
	const seenTrade = $derived(seenOf(item, ['can_be_gifted', 'can_be_sold']));
	const seenTogether = $derived(seenOf(item, ['one_player_can_harvest', 'more_with_two_players']));
</script>

{#if trade.length > 0 || cooperation.length > 0 || seenTrade.length > 0 || seenTogether.length > 0}
	<Fold title={trade.length > 0 || cooperation.length > 0 ? m.marks : m.marksSeen}>
		{#if trade.length > 0}
			<p>
				{m.trade}: {#each tradeLines as { claim, words }, i (i)}{i > 0 ? ' / ' : ''}{words} {#if !tradeLines[i + 1] || !sameSureness(claim, tradeLines[i + 1]!.claim)}<ClaimState {claim} {page} />{/if}{/each}
			</p>
		{/if}
		<SeenAnswers facts={seenTrade} {page} />
		{#if trade.length > 0}
			<Aside words={[...(tradeLines.length > 1 ? [m.tradeDiffers] : []), giftsRead ? (item.sellMenu ? m.saleServerOpen : m.saleOpen) : m.tradeOpen].join(page.m.systems.space)} />
			{#if hasChecked(seenTrade)}<Aside words={page.m.seen.exception} />{/if}
		{/if}
		{#each cooperation as { claim }, i (i)}
			<p>{m.cooperation}: {claim.value ? m.cooperationMark[claim.value] : ''} <ClaimState {claim} {page} /></p>
		{/each}
		<SeenAnswers facts={seenTogether} {page} />
	</Fold>
{/if}
