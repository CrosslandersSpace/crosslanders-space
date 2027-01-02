<script lang="ts">
	import { OFF_MENU } from '../contracts/menu.ts';
	import { said } from '../languages/plaza.ts';
	import { viewById, type View, type ViewId } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';

	/** Pages that go on from here. Each pair is named on both; a page without data yet is on none. */
	let { view, page }: { view: View; page: PageContext } = $props();
	const PAIRS: [ViewId, ViewId][] = [
		['G04', 'G02'],
		['G04', 'G10'],
		['G05', 'G02'],
		['G05', 'G10'],
		['G06', 'G07'],
		['G06', 'G10'],
		['G06', 'I01V'],
		['G07', 'I01V'],
		['G07', 'G08'],
		['G07', 'G11'],
		['G08', 'G05'],
		['G08', 'I01V'],
		['G09', 'G10'],
		['G09', 'I01V'],
		['G10', 'G15'],
		['G11', 'G12'],
		['G12', 'G05'],
		['G13', 'G15'],
		['G08', 'I04V'],
		['I01V', 'I03V'],
		['I01V', 'I04V'],
		['I03V', 'I04V']
	];
	const related = $derived(PAIRS.flatMap(([a, b]) => (a === view.id ? viewById(b) : b === view.id ? viewById(a) : [])));
	/** Lists of the page itself that its menu leaves out. */
	const lists = $derived(OFF_MENU.flatMap((o) => (o.view === view.id && o.list ? [o.list] : [])));
	const m = $derived(page.m);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the path of a view -->
{#if related.length + lists.length > 0}
	<nav aria-label={m.filter.related}>
		<h2>{m.filter.related}</h2>
		<ul>
			{#each related as v (v.id)}<li><a href="/{page.locale}/{v.path}">{said(v.title, page.locale)}</a></li>{/each}
			{#each lists as list (list)}<li><a href="/{page.locale}/{view.path}?list={list}">{m.systems.sections[list]}</a></li>{/each}
		</ul>
	</nav>
{/if}
