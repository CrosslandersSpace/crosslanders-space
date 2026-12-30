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
	import Later from './Later.svelte';
	import RelatedPages from './RelatedPages.svelte';
	import Sections from './Sections.svelte';
	import Themes from './Themes.svelte';

	/**
	 * A list of the guide on one card: its parts as buttons, what is asked for, and at the end the ways on and what is not known.
	 * `open`: one of its things, on the card beside it, with the way back. `first`: the address of the one that a wide window gets beside the list by itself.
	 */
	let { view, sections, selected, themes, filter, end, heading, title, sample, here, query, open = null, first = null, page, children }: {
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
		open?: { card: Snippet; key: string; label: string; back: { href: string; words: string }; away: boolean } | null;
		first?: string | null;
		page: PageContext;
		children: Snippet;
	} = $props();
	const m = $derived(page.m);
	/** The one that is open is among them in any case. The currencies stand as pictures above the merchants. */
	const offered = $derived(sections.filter((s) => s.key === selected || (s.key !== 'currencies' && isListInMenu(view.id, s.key))));
</script>

<!-- From one list to the next, and to a thing in it, without a new page. -->
<svelte:head><script type="module" src={screen}></script></svelte:head>
{#snippet list()}
	<GamePane name="list" key="{view.id} {selected} {query}" label={title}>
		{#if open}<p class="title">{title}</p>{:else}{@render heading()}{/if}
		{#if sample && !open}<p class="note">{m.sampleData}</p>{/if}
		{#if offered.length > 1}<Sections sections={offered} {selected} view={view.id} {here} chips {page} />{/if}
		{@render filter()}
		{@render children()}
		{@render end()}
		{#if !open}
			<Themes groups={themes} {page} />
			<RelatedPages {view} {page} />
			<AboutPage {page} />
		{/if}
	</GamePane>
{/snippet}
<GameScreen form="menu" even={open !== null || first !== null} chosen={open !== null} beside={open ? 'card' : first ? 'later' : null} back={open?.back ?? null} away={open?.away ?? false}>
	{#if open}
		<GamePane name="facts" key={open.key} label={open.label}>
			{@render heading()}
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<div class="record">{@render open.card()}</div>
			<AboutPage {page} />
		</GamePane>
	{/if}
	{@render list()}
	{#if first && !open}<Later of={first} />{/if}
</GameScreen>

<style>
	:global([data-screen]) :is(:global(h1), .title) {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
		font-weight: 700;
	}
	/* Below the title of the thing, and each apart from what is above it. */
	.record.record :global(h2) {
		margin: 1rem 0 0.25rem;
		font-size: 1rem;
	}
	.record.record :global(h3) {
		margin: 0.6rem 0 0.2rem;
		font-size: 0.875rem;
	}
</style>
