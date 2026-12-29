<script lang="ts">
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import { partsOf } from '../collection-parts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ListedCollection } from '../server/read-model/read.ts';
	import AboutPage from './AboutPage.svelte';
	import CollectionCard from './CollectionCard.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import RecordBackup from './RecordBackup.svelte';
	import RecordMany from './RecordMany.svelte';
	import RecordOpen from './RecordOpen.svelte';
	import RecordOverview from './RecordOverview.svelte';

	/** What the reader has: marks on the pictures of the game's sets, the way to the same marks in the encyclopedia, and the rest folded. */
	let { records, small, heading, end, sample, page }: {
		records: ListedCollection[];
		small: Record<string, Picture>;
		heading: Snippet;
		/** The other pages of the list. */
		end: Snippet;
		sample: boolean;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const hasItems = (c: ListedCollection): boolean => (c.items ?? []).some((t) => t.state === 'resolved') || c.parts.some(hasItems);
	const marked = $derived(records.some(hasItems));
	const groupsIn = (c: ListedCollection): ListedCollection[] => partsOf(c).flatMap((p) => [...(p.kind === 'group' ? [p] : []), ...groupsIn(p)]);
	const groups = $derived(records.flatMap(groupsIn));
	/** The first group lies open, so that there is something to press at once, unless the address asks for another. */
	const opened = $derived((groups.find((g) => g.open) ?? groups[0])?.id ?? null);
</script>

<!-- To a thing, and to the list of all of them, without a new page. -->
<svelte:head><script type="module" src={screen}></script></svelte:head>
<GameScreen form="menu">
	<GamePane name="list" key="records" label={m.records.own}>
		{@render heading()}
		{#if sample}<p class="note">{m.sampleData}</p>{/if}
		<div class="mine">
			<RecordOverview {page} />
			<RecordOpen {page} />
			<RecordBackup {page} />
			{#if marked}<RecordMany below {page} />{/if}
		</div>
		<p data-part="stamped" role="status"></p>
		{#each records as record (record.id)}<CollectionCard {record} {small} {opened} {page} />{/each}
		{@render end()}
		<AboutPage {page} />
	</GamePane>
</GameScreen>

<style>
	:global([data-screen]) :global(h1) {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}
	/* The folds stand beside each other until one is opened. */
	.mine {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: 0 0.5rem;
	}
	.mine > :global(section) {
		display: contents;
	}
	.mine :global(:is(details, section > *)) {
		margin-block: 0.25rem;
	}
	.mine :global(details[open]) {
		flex-basis: 100%;
	}
	.mine :global(details:not([open]) > summary) {
		display: grid;
		align-content: center;
		min-height: 2.75rem;
		padding: 0 1rem;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		list-style: none;
		color: var(--ink);
		background: var(--button);
	}
	.mine :global(details:not([open])) {
		padding: 0;
		border: 0;
		background: none;
	}
	.mine :global(details:not([open]) > summary:hover) {
		background: var(--chosen);
	}
</style>
