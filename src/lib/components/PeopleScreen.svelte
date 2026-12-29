<script lang="ts">
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { byPortrait } from '../people-order.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import AboutPage from './AboutPage.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import PeopleTiles from './PeopleTiles.svelte';

	/** Everybody: first those with a friendship. Once something is asked for, only what was found. */
	let {
		refs,
		friends,
		portraits,
		first,
		heading,
		filter,
		end,
		sample,
		peoplePage,
		page
	}: {
		refs: EntityRef[];
		friends: EntityRef[];
		portraits: Record<string, Picture>;
		/** The first page of the list, with nothing asked for. */
		first: boolean;
		heading: Snippet;
		filter: Snippet;
		/** What the list leaves out, and its other pages. */
		end: Snippet;
		sample: boolean;
		peoplePage: PageContext;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const known = $derived([...friends].sort(byPortrait(portraits, peoplePage)));
	const above = $derived(new Set(first ? known.map((ref) => ref.id) : []));
	const others = $derived(refs.filter((ref) => !above.has(ref.id)));
</script>

<!-- From somebody to the next without a new page. -->
<svelte:head><script type="module" src={screen}></script></svelte:head>
<GameScreen form="menu" wide>
	<GamePane name="list" key="people" label={m.person.choose}>
		{@render heading()}
		{#if sample}<p class="note">{m.sampleData}</p>{/if}
		{@render filter()}
		{#if first && known.length > 0}
			<PeopleTiles people={known} {portraits} page={peoplePage} />
			{#if others.length > 0}<h2>{m.person.others}</h2>{/if}
		{/if}
		{#if others.length > 0}<PeopleTiles people={others} {portraits} {page} />{/if}
		{@render end()}
		<AboutPage {page} />
	</GamePane>
</GameScreen>

<style>
	h2 {
		margin: 1.25rem 0 0.5rem;
		font-size: 1rem;
	}
	:global([data-screen]) :global(h1) {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
	}
</style>
