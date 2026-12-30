<script lang="ts">
	import type { Snippet } from 'svelte';
	import { doubtMark } from '../claims.ts';
	import { aboutField } from '../gaps.ts';
	import { firstFacts, priceIn } from '../item-brief.ts';
	import type { ItemFactsPage, Shown } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Pieces from './Pieces.svelte';
	import type { CategoryChoice } from '../server/read-model/item-page.ts';
	import ItemTags from './ItemTags.svelte';
	import RecordText from './RecordText.svelte';
	import WaySign from './WaySign.svelte';
	import WhereLine from './WhereLine.svelte';

	/** The name, what it belongs to, the sentence of the game, and at most three facts. What it costs is at the foot of the card, and all else in the tabs below. */
	let { item, title, first, facts, choices = [], small = {}, page }: { item: Shown; title: Snippet; /** Below the name, before all that is said. */ first?: Snippet; facts: ItemFactsPage; /** What the list can be asked for. */ choices?: CategoryChoice[]; /** Of the things that are named here. */ small?: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const lines = $derived(firstFacts(facts, item.kind, m));
	const price = $derived(priceIn(lines, m));
	const rows = $derived(lines.filter((l) => l !== price));
	const about = $derived(aboutField(item, page));
</script>

{@render title()}
<WhereLine stands={item.stands} {page} />
{@render first?.()}
<ItemTags {item} {choices} {page} />
{#if about}<div class="said"><RecordText of={item} field={about} {page} /></div>{/if}
<dl>
	{#each rows as { key, title: name, pieces, words, mark, tab } (key)}
		<div>
			<dt><WaySign of={key} words={name} /></dt>
			<dd>
				{#if words}<span>{words}</span>{:else}<Pieces {pieces} {small} more="#tab-{tab}" {page} />{/if}
				{#if mark && doubtMark(mark, m)}<a class="mark" href="#tab-about">{doubtMark(mark, m)}</a>{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.said {
		font-size: 0.8125rem;
		line-height: 1.4;
		color: var(--quiet);
	}
	.said :global(p) {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin: 0;
	}
	:global([data-pane='facts'] > .moves > :is(h1, h2)) {
		margin: 0;
		font-size: 1.3125rem;
		line-height: 1.25;
		word-break: auto-phrase;
	}
	dl {
		display: grid;
		gap: 0;
		margin: 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: fit-content(40%) minmax(0, 1fr);
		align-items: start;
		gap: 0 0.75rem;
	}
	dt {
		display: flex;
		align-items: center;
		min-width: 0;
		min-height: 2.75rem;
		font-weight: 400;
		overflow-wrap: anywhere;
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.9rem;
		min-height: 2.75rem;
		margin: 0;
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
