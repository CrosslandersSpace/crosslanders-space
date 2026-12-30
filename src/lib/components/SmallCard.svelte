<script lang="ts">
	import { doubtMark } from '../claims.ts';
	import { cardWays } from '../item-brief.ts';
	import { setGivers, type Givers } from '../givers.ts';
	import { itemFacts } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import CardBar from './CardBar.svelte';
	import WayLine from './WayLine.svelte';
	import WaySign from './WaySign.svelte';
	import WhereLine from './WhereLine.svelte';
	import WordText from './WordText.svelte';

	/** What a thing is that is mentioned beside another one: its picture, its name and how to get it. All else is on its own page. */
	let { item, picture, small, givers = {}, faces = {}, page }: { item: ItemPage; picture: Picture | null; small: Record<string, Picture>; givers?: Givers; faces?: Record<string, Picture>; page: PageContext } = $props();
	setGivers(() => ({ givers, faces }));
	const m = $derived(page.m);
	const word = $derived(page.wordOf(item));
	const own = $derived(page.pathOf({ type: 'item', id: item.id })!);
	const ways = $derived(cardWays(itemFacts(item, page), item.kind, m));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
<article data-card={item.id}>
	<CardBar {picture} {page}><h2>{#if word}<WordText {word} {page} />{:else}{m.unknown}{/if}</h2></CardBar>
	<WhereLine stands={item.stands} brief {page} />
	<div class="body">
		<dl>
			{#each ways as { key, title, pieces, words, mark, list } (key)}
				<div>
					<dt><WaySign of={key} words={title} /></dt>
					<dd>
						{#if words && list}<a class="list" href="{own}#{list}">{words}</a>{#if picture}<img class="gets" src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}{:else if words}<span>{words}</span>{:else}<WayLine {pieces} {small} more={own} own={{ picture, kind: item.kind ?? 'other' }} {page} />{/if}
						{#if mark && doubtMark(mark, m)}<span class="note">{doubtMark(mark, m)}</span>{/if}
					</dd>
				</div>
			{/each}
		</dl>
	</div>
	<a class="whole" href={own}>{m.screen.cardWhole}</a>
</article>

<style>
	article {
		max-width: 26rem;
		margin: auto;
		color: var(--ink);
	}
	.body {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.gets {
		width: 1.6rem;
		height: 1.6rem;
		margin-inline-start: auto;
		object-fit: contain;
	}
	dl {
		flex: 1;
		min-width: 0;
		margin: 0.4rem 0;
	}
	dl > div {
		display: grid;
		align-items: start;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0 0.6rem;
	}
	dt {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 400;
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.4rem;
		margin: 0;
	}
	/* The sign of the shop before it says the same. */
	dd :global(.giver small) {
		position: absolute;
		clip-path: inset(50%);
	}
	.list {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
	.whole {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 2.75rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	.whole:hover {
		background: var(--chosen);
	}
</style>
