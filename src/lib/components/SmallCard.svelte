<script lang="ts">
	import { doubtMark } from '../claims.ts';
	import { firstFacts } from '../item-brief.ts';
	import { itemFacts } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import Pieces from './Pieces.svelte';
	import WordText from './WordText.svelte';

	/** What a thing is that is mentioned beside another one: its picture, its name and how to get it. All else is on its own page. */
	let { item, picture, small, page }: { item: ItemPage; picture: Picture | null; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const word = $derived(page.wordOf(item));
	const own = $derived(page.pathOf({ type: 'item', id: item.id })!);
	const ways = $derived(firstFacts(itemFacts(item, page), item.kind, m).filter((f) => f.tab === 'get'));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
<article data-card={item.id} aria-labelledby="card-name">
	<div class="bar">
		<!-- The script shows them: without it this is a page. -->
		<button type="button" data-card-back hidden aria-label={m.screen.cardBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 4.500 7 12l7.500 7.500 1.900-1.900L10.800 12l5.600-5.600z" /></svg></button>
		<h2 id="card-name" tabindex="-1">{#if word}<WordText {word} {page} />{:else}{m.unknown}{/if}</h2>
		<button type="button" data-card-close hidden aria-label={m.screen.cardClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.300 4.500 5.700 5.700 5.700-5.700 1.800 1.800-5.700 5.700 5.700 5.700-1.800 1.800-5.700-5.700-5.700 5.700-1.800-1.800 5.700-5.700-5.700-5.700z" /></svg></button>
	</div>
	<div class="body">
		{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}
		<dl>
			{#each ways as { key, title, pieces, words, mark } (key)}
				<div>
					<dt>{title}</dt>
					<dd>
						{#if words}<span>{words}</span>{:else}<Pieces {pieces} {small} more={own} {page} />{/if}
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
		max-width: 24rem;
		margin: auto;
		color: var(--ink);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	h2 {
		flex: 1;
		margin: 0;
		font-size: 1.0625rem;
		line-height: 1.3;
		outline: 0;
		word-break: auto-phrase;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
	button[hidden] {
		display: none;
	}
	svg {
		width: 1.3rem;
		fill: currentColor;
	}
	.body {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	img {
		flex: none;
		width: 5.5rem;
		height: 5.5rem;
		object-fit: contain;
	}
	dl {
		flex: 1;
		min-width: 0;
		margin: 0.4rem 0;
	}
	dt {
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--quiet);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.6rem;
		margin: 0;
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
