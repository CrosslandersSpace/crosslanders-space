<script lang="ts">
	import { said } from '../languages/plaza.ts';
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import { viewById } from '../contracts/views.ts';
	import { backHref, backTo, type Back } from '../back.ts';
	import { setGivers } from '../givers.ts';
	import { hasGaps, textsShown } from '../gaps.ts';
	import { firstFacts, priceIn } from '../item-brief.ts';
	import { itemFacts } from '../item-facts.ts';
	import { iconOf } from '../item-icon.ts';
	import { pageContext, type PageContext } from '../page-context.ts';
	import { axesFor } from '../records/model.ts';
	import { searchQuery, SONGS } from '../search-address.ts';
	import type { Look, ModelFacts, Picture } from '../server/assets/shown.ts';
	import type { Hearable } from '../server/assets/songs.ts';
	import type { SearchContent } from '../server/read-model/item-page.ts';
	import type { Compared } from '../server/read-model/compared.ts';
	import type { Goes } from '../server/read-model/goes.ts';
	import type { PageContent } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import CompareBar from './CompareBar.svelte';
	import CompareCard from './CompareCard.svelte';
	import BoardPanel from './BoardPanel.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import ItemNeeds from './ItemNeeds.svelte';
	import PlantLikes from './PlantLikes.svelte';
	import ItemPrice from './ItemPrice.svelte';
	import ItemLook from './ItemLook.svelte';
	import ItemSearch from './ItemSearch.svelte';
	import ItemTabs from './ItemTabs.svelte';
	import ItemTop from './ItemTop.svelte';
	import RecordPanel from './RecordPanel.svelte';
	import SongList from './SongList.svelte';
	import SongNotes from './SongNotes.svelte';
	import SongPart from './SongPart.svelte';
	import SongPlayer from './SongPlayer.svelte';
	import type { SongsContent } from '../server/read-model/songs.ts';
	import { byName } from '../songs/order.ts';
	import type { ItemPage } from '../server/read-model/read.ts';

	/**
	 * The one screen of the items: left what one chooses from, right one card with the thing and what is said of it. Without a
	 * chosen item it is the list, and room for its first. `list`: the leaf that the reader came from, or that of its kind.
	 */
	let {
		list,
		listPictures,
		content = null,
		compared = null,
		pictures = {},
		itemPage,
		heading,
		picture = null,
		looks = [],
		small = {},
		faces = {},
		model = null,
		shownOn = null,
		hearable = null,
		allHearable = [],
		songsSample = false,
		dialogues = [],
		goes = null,
		sample,
		here,
		keep = '',
		from = null,
		page
	}: {
		list: SearchContent | SongsContent;
		listPictures: Record<string, Picture>;
		content?: (Extract<PageContent, { kind: 'entity' }> & { entity: ItemPage }) | null;
		/** Two or three things beside each other, in the place of one. */
		compared?: Compared | null;
		pictures?: Record<string, Picture>;
		/** The names of what the item leads to. */
		itemPage: PageContext;
		heading: Snippet;
		picture?: Picture | null;
		looks?: Look[];
		small?: Record<string, Picture>;
		/** Of the people from whom it comes. */
		faces?: Record<string, Picture>;
		model?: ModelFacts | null;
		/** Of a dye: the name of the thing that its model is of. */
		shownOn?: string | null;
		hearable?: Hearable | null;
		/** The numbers of the songs that can be heard, for their list. */
		allHearable?: string[];
		songsSample?: boolean;
		dialogues?: string[];
		/** Where one goes on from it. */
		goes?: Goes | null;
		sample: boolean;
		here: string;
		keep?: string;
		/** The list that the reader came from, if it is not this one. */
		from?: Back | null;
		page: PageContext;
	} = $props();
	setGivers(() => ({ givers: content?.givers ?? {}, faces }));
	const m = $derived(page.m);
	const s = $derived(m.screen);
	const items = viewById('I01V').path;
	const query = $derived(list.kind === 'songs' ? SONGS : searchQuery(list.conditions, list.paging.page, list.release));
	const listHref = $derived(`/${page.locale}/${items}${query}`);
	/** The names on the list are texts of their own, and lead to the same list again: the whole one is named too, or that of the kind would take its place. */
	const listPage = $derived(pageContext(page.locale, m, list.texts, backTo(items, query || '?')));
	const item = $derived(content?.entity ?? null);
	const away = $derived(from && from.path !== items ? from : null);
	const back = $derived(
		!item ? (compared ? { href: listHref, words: s.toList } : null)
		: away ? { href: backHref(away, page.locale), words: m.filter.back(away.view ? said(away.view.title, page.locale) : m.search.site) }
		: { href: listHref, words: s.toList }
	);
	const facts = $derived(item && itemFacts(item, itemPage));
	const price = $derived(item && facts && priceIn(firstFacts(facts, item.kind, m), m));
	const word = $derived(item && itemPage.wordOf(item));
	const hasGap = $derived(!!item && (word?.gap === true || hasGaps(itemPage, textsShown(item, false, itemPage))));
	const place = $derived(list.kind === 'songs' ? m.songs.list : said(viewById('I01V').title, page.locale));
	const first = $derived(list.kind === 'songs' ? byName(list.songs.filter((s) => s.found), listPage)[0]?.ref : list.results[0]?.ref);
</script>

{#snippet listPane()}
	{#snippet player()}<SongPart slot="" page={listPage} />{/snippet}
	{#snippet aside()}<CompareBar list={listHref} page={listPage} />{/snippet}
	<GamePane name="list" key={query || 'all'} label={s.list} foot={list.kind === 'songs' && allHearable.length > 0 ? player : list.kind === 'search' ? aside : undefined}>
		<div class="head">
			{#if item || compared}<p>{place}</p>{:else}{@render heading()}{/if}
		</div>
		{#if sample && !item && !compared}<p class="note">{m.sampleData}</p>{/if}
		{#if list.kind === 'songs'}<SongList content={list} hearable={allHearable} {small} sample={songsSample} here="/{page.locale}/{items}" chosen={item?.id ?? null} page={listPage} />
		{:else}<ItemSearch content={list} pictures={listPictures} {small} here="/{page.locale}/{items}" chosen={item?.id ?? null} page={listPage} />{/if}
	</GamePane>
{/snippet}
<!-- From one thing to the next without a new page. Without it each link is one. -->
<svelte:head><script type="module" src={screen}></script></svelte:head>
<GameScreen form="menu" chosen={!!item || compared !== null} beside={item ? 'card' : compared ? 'whole' : first ? 'later' : null} {back} away={away !== null}>
	{#if compared}
		<GamePane name="facts" key="compare:{compared.things.map((c) => c.entity.id).join()}" label={m.compare.title}>
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- made above -->
			<div class="head">{@render heading()}<a class="none" href={listHref} data-compare-clear aria-label={m.compare.clear} title={m.compare.clear}><span aria-hidden="true">×</span></a></div>
			<CompareCard {compared} {pictures} {small} {faces} list={listHref} page={pageContext(page.locale, m, compared.texts, backTo(items, query || '?'))} />
		</GamePane>
	{/if}
	{#if !item}{@render listPane()}{/if}
	{#if item && facts && content}
		{#snippet mine()}{#if price}<ItemPrice {price} {small} page={itemPage} />{/if}<RecordPanel of={{ type: 'item', id: item.id }} axes={axesFor('item', item.systems?.emote !== undefined)} small={price !== null} {page} />{/snippet}
		<!-- What stands in a home and plays has its look in the place of the thing. -->
		{#snippet tune()}<div class="player beside"><SongPlayer {item} low hearable={hearable !== null} page={itemPage} /></div>{/snippet}
		<!-- First what it is called; it stands at the right of the thing, or below it. -->
		<GamePane name="facts" key={item.id} label={s.facts} foot={mine}>
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<!-- The script shows it after a step from one thing to the next. -->
			<button class="step" type="button" data-step-back hidden><span aria-hidden="true">‹</span> <span data-part="name"></span></button>
			<ItemTop {item} title={heading} first={item.song && model ? tune : undefined} {facts} choices={list.kind === 'songs' ? [] : list.categories} {small} page={itemPage} />
			{#if item.song}<SongNotes {item} sample={hearable?.sample ?? null} page={itemPage} />{/if}
			{#if content.texts.notShown.texts}<Aside words={m.notShown.texts} />{/if}
			{#if hasGap}<Aside words={m.systems.template} />{/if}
			<ItemTabs {item} {facts} {here} {keep} {dialogues} {goes} page={itemPage}>
				{#snippet needs(side)}{#if side === 'own'}<PlantLikes {item} choices={list.kind === 'songs' ? [] : list.categories} {small} page={itemPage} />{/if}<ItemNeeds {item} {side} {small} page={itemPage} />{/snippet}
				{#snippet boards()}<BoardPanel id={item.id} {page} />{/snippet}
			</ItemTabs>
		</GamePane>
		<GamePane name="thing" key={item.id} label={s.thing}>
			{#if item.song && !model}<div class="player"><SongPlayer {item} hearable={hearable !== null} {picture} page={itemPage} /></div>
			{:else}<ItemLook id={item.id} kind={iconOf(item.kind, item.classification.map((c) => c.kind))} {picture} {looks} {model} {shownOn} systems={item.systems} page={itemPage} />{/if}
		</GamePane>
	{/if}
	<!-- After the thing that was asked for, but at the left of it. -->
	{#if item}{@render listPane()}
	<!-- Kept free for the first of the list. The script brings it on a wide window, when the list is there. -->
	{:else if first && !compared}<div class="later" data-later={listPage.pathOf(first)}></div>{/if}
</GameScreen>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-block-end: 0.4rem;
	}
	.head :is(p, :global(h1), :global(h2)) {
		margin: 0;
		font-size: 1.0625rem;
		font-weight: 700;
		line-height: 1.3;
	}
	.none {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		margin-inline-start: auto;
		border-radius: 50%;
		font-size: 1.3rem;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	.none:hover {
		background: var(--chosen);
	}
	.step {
		min-height: 2.75rem;
		padding: 0 0.9rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	.player {
		display: grid;
		align-content: safe center;
		height: 100%;
		padding: 0.25rem 1rem;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.beside {
		display: block;
		height: auto;
		padding: 0;
		box-shadow: none;
	}
	/* An empty card, where the first one will lie. */
	.later {
		border-radius: 1.6rem;
		background: color-mix(in srgb, var(--paper) 45%, transparent);
	}
	@media (min-width: 52.01rem) {
		.later {
			grid-area: 1 / 2 / span 2;
		}
	}
	@media (max-width: 52rem) {
		.later {
			display: none;
		}
	}
	@media (scripting: none) {
		.later {
			display: none;
		}
	}
</style>
