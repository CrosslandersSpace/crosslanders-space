<script lang="ts">
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import { isListInMenu } from '../contracts/menu.ts';
	import type { View } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { SectionLink } from '../server/read-model/systems.ts';
	import type { ThemeGroup } from '../server/read-model/themes.ts';
	import AboutPage from './AboutPage.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import RelatedPages from './RelatedPages.svelte';
	import Sections from './Sections.svelte';
	import Themes from './Themes.svelte';

	/** A list of the guide on one card: its parts as buttons, what is asked for, and at the end the ways on and what is not known. */
	let { view, sections, selected, themes, filter, end, heading, title, sample, here, query, page, children }: {
		view: View;
		sections: SectionLink[];
		selected: SectionLink['key'];
		themes: ThemeGroup[];
		filter: Snippet;
		/** What the list leaves out, and its other pages. */
		end: Snippet;
		heading: Snippet;
		title: string;
		sample: boolean;
		here: string;
		/** What was asked for, with the page of the list: another one is another list. */
		query: string;
		page: PageContext;
		children: Snippet;
	} = $props();
	const m = $derived(page.m);
	/** The one that is open is among them in any case. The currencies stand as pictures above the merchants. */
	const offered = $derived(sections.filter((s) => s.key === selected || (s.key !== 'currencies' && isListInMenu(view.id, s.key))));
</script>

<!-- From one list to the next, and to a thing in it, without a new page. -->
<svelte:head><script type="module" src={screen}></script></svelte:head>
<GameScreen form="menu">
	<GamePane name="list" key="{view.id} {selected} {query}" label={title}>
		{@render heading()}
		{#if sample}<p class="note">{m.sampleData}</p>{/if}
		{#if offered.length > 1}<Sections sections={offered} {selected} view={view.id} {here} chips {page} />{/if}
		{@render filter()}
		{@render children()}
		{@render end()}
		<Themes groups={themes} {page} />
		<RelatedPages {view} {page} />
		<AboutPage {page} />
	</GamePane>
</GameScreen>

<style>
	:global([data-screen]) :global(h1) {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}
</style>
