<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import { searchQuery } from '../search-address.ts';
	import type { Goes } from '../server/read-model/goes.ts';
	import Fold from './Fold.svelte';
	import Mention from './Mention.svelte';

	/** The others of its set, or what takes this dye: a few pictures, and the way to the list of all. `page` has the names of these. */
	let { goes, dye = null, page }: { goes: Goes; /** Of what the things are asked that take it; null: of the set. */ dye?: string | null; page: PageContext } = $props();
	const m = $derived(page.m);
	const s = $derived(m.screen);
	const pictureOf = pictures();
	const list = $derived(`/${page.locale}/${viewById('I01V').path}`);
	const set = $derived(dye === null ? goes.set : null);
	const word = $derived(set && page.labelOf(set.name));
	const none = { text: '', categories: [], method: null };
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the path of a view -->
{#snippet things(all: Goes['takers'][number]['things'], total: number, others: number, query: string)}
	<div class="things">
		{#each all as { target }, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}
		{#if others > all.length}<a class="all" href="{list}{query}">{s.seeAll(total)}</a>{/if}
	</div>
{/snippet}
{#if set && word && 'text' in word}
	<Fold id="part-set" title={s.sameSet}>
		<!-- Its name stands above, among what the thing belongs to. -->
		{@render things(set.things, set.total, set.total - 1, searchQuery({ ...none, categories: [set.key] }))}
	</Fold>
{:else if dye !== null && goes.takers.length > 0}
	<Fold id="part-takers" title={s.takers}>
		{#each goes.takers as { kind, total, things: all } (kind)}
			<h3>{m.item.kinds[kind]} <small>({total})</small></h3>
			{@render things(all, total, total, searchQuery({ ...none, kind, takes: dye }))}
		{/each}
	</Fold>
{/if}

<style>
	h3 {
		margin: 0.4rem 0 0;
		font-size: 1rem;
	}
	.things {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		position: relative;
	}
	/* The name of each stands above the row from its beginning, so that the last one does not stick out of the box. */
	.things > :global(.mention) {
		position: static;
	}
	.all {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 0.9rem;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	.all:hover {
		background: var(--chosen);
	}
</style>
