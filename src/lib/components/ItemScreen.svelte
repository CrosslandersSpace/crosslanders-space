<script lang="ts">
	import type { Snippet } from 'svelte';
	import { viewById } from '../contracts/views.ts';
	import { backTo } from '../back.ts';
	import { hasNameGap } from '../contracts/name-gap.ts';
	import { hasGaps, textsShown } from '../gaps.ts';
	import { itemFacts } from '../item-facts.ts';
	import { iconOf } from '../item-icon.ts';
	import { pageContext, type PageContext } from '../page-context.ts';
	import { axesFor } from '../records/model.ts';
	import { searchQuery } from '../search-address.ts';
	import type { ModelFacts, Picture } from '../server/assets/shown.ts';
	import type { Hearable } from '../server/assets/songs.ts';
	import type { SearchContent } from '../server/read-model/item-page.ts';
	import type { PageContent } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import BoardPanel from './BoardPanel.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import ItemLook from './ItemLook.svelte';
	import ItemSearch from './ItemSearch.svelte';
	import ItemTabs from './ItemTabs.svelte';
	import ItemTop from './ItemTop.svelte';
	import RecordPanel from './RecordPanel.svelte';
	import SongPlayer from './SongPlayer.svelte';
	import type { ItemPage } from '../server/read-model/read.ts';

	/**
	 * The one screen of the items: left what one chooses from, in the middle the thing, right what is said of it. Without a
	 * chosen item it is the list alone, before the place. `list`: the leaf that the reader came from, or that of its kind.
	 */
	let {
		list,
		listPictures,
		content = null,
		heading,
		picture = null,
		small = {},
		model = null,
		hearable = null,
		dialogues = [],
		sample,
		here,
		keep = '',
		page
	}: {
		list: SearchContent;
		listPictures: Record<string, Picture>;
		content?: (Extract<PageContent, { kind: 'entity' }> & { entity: ItemPage }) | null;
		heading: Snippet;
		picture?: Picture | null;
		small?: Record<string, Picture>;
		model?: ModelFacts | null;
		hearable?: Hearable | null;
		dialogues?: string[];
		sample: boolean;
		here: string;
		keep?: string;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const s = $derived(m.screen);
	const items = viewById('I01V').path;
	const query = $derived(searchQuery(list.conditions, list.paging.page, list.release));
	/** The names on the list are texts of their own, and lead to the same list again. */
	const listPage = $derived(pageContext(page.locale, m, list.texts, backTo(items, query)));
	const item = $derived(content?.entity ?? null);
	const facts = $derived(item && itemFacts(item, page));
	const word = $derived(item && page.wordOf(item));
	const hasGap = $derived(!!item && ((!!word && hasNameGap(word.text)) || hasGaps(page, textsShown(item, false, page))));
</script>

<GameScreen form="menu" chosen={!!item} back={item && { href: `/${page.locale}/${items}${query}`, words: s.toList }}>
	{#if item && facts && content}
		<GamePane name="thing" key={item.id} label={s.thing}>
			{#if item.song}<div class="player"><SongPlayer {item} {hearable} {page} /></div>
			{:else}<ItemLook id={item.id} kind={iconOf(item.kind, item.classification.map((c) => c.kind))} {picture} {model} systems={item.systems} {page} />{/if}
		</GamePane>
		<GamePane name="facts" key={item.id} label={s.facts}>
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<ItemTop {item} title={heading} {facts} {small} {page} />
			{#if content.texts.notShown.texts}<Aside words={m.notShown.texts} />{/if}
			{#if hasGap}<Aside words={m.systems.template} />{/if}
			<ItemTabs {item} {facts} {here} {keep} {dialogues} {page}>
				{#snippet mine()}<RecordPanel of={{ type: 'item', id: item.id }} axes={axesFor('item', item.systems?.emote !== undefined)} {page} />{/snippet}
				{#snippet boards()}<BoardPanel id={item.id} {page} />{/snippet}
			</ItemTabs>
		</GamePane>
	{/if}
	<!-- After the thing that was asked for, but at the left of it. -->
	<GamePane name="list" key={query || 'all'} label={s.list}>
		{#if !item}
			{@render heading()}
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
		{/if}
		<ItemSearch content={list} pictures={listPictures} here="/{page.locale}/{items}" chosen={item?.id ?? null} page={listPage} />
	</GamePane>
</GameScreen>

<style>
	:global([data-pane='list'] h1) {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
	}
	.player {
		height: 100%;
		overflow-y: auto;
		padding: 0.25rem 1rem 1rem;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.player :global(.song) {
		margin: 0;
		border: 0;
		padding: 0;
	}
</style>
