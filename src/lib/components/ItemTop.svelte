<script lang="ts">
	import type { Snippet } from 'svelte';
	import { doubtMark } from '../claims.ts';
	import { viewById } from '../contracts/views.ts';
	import { firstFacts } from '../item-brief.ts';
	import type { ItemFactsPage, Shown } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Pieces from './Pieces.svelte';
	import { searchQuery } from '../search-address.ts';

	/** The name and at most three facts: how to get the thing, what that takes, what it is for. All else is in the tabs below. */
	let { item, title, facts, small = {}, page }: { item: Shown; title: Snippet; facts: ItemFactsPage; /** Of the things that are named here. */ small?: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const rows = $derived(firstFacts(facts, item.kind, m));
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
{#if item.kind}<p class="kind"><a href="/{page.locale}/{viewById('I01V').path}{searchQuery({ text: '', categories: [], method: null, kind: item.kind })}">{m.item.kinds[item.kind]}</a></p>{/if}
{@render title()}
<dl>
	{#each rows as { key, title: name, pieces, words, mark, tab } (key)}
		<div>
			<dt>{name}</dt>
			<dd>
				{#if words}<span>{words}</span>{:else}<Pieces {pieces} {small} more="#tab-{tab}" {page} />{/if}
				{#if mark && doubtMark(mark, m)}<a class="mark" href="#tab-about">{doubtMark(mark, m)}</a>{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.kind {
		margin: 0;
		font-size: 0.875rem;
	}
	.kind a {
		padding-block: 0.7rem;
	}
	:global([data-pane='facts'] > .moves > :is(h1, h2)) {
		margin: 0 0 0.4rem;
		font-size: 1.5rem;
		line-height: 1.25;
		word-break: auto-phrase;
	}
	dl {
		display: grid;
		gap: 0.25rem;
		margin: 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: 4.75rem minmax(0, 1fr);
		align-items: start;
		gap: 0 0.75rem;
	}
	dt {
		margin-block: 0.45rem;
		padding: 0.15rem 0.3rem;
		text-align: center;
		border-radius: 1rem;
		font-size: 0.8125rem;
		color: var(--on-dark);
		background: var(--ink);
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
