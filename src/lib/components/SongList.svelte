<script lang="ts">
	import { collectDoubts } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { SongsContent } from '../server/read-model/songs.ts';
	import { byName } from '../songs/order.ts';
	import { waysTo } from '../songs/ways.ts';
	import AboutPage from './AboutPage.svelte';
	import Aside from './Aside.svelte';
	import HearButton from './HearButton.svelte';
	import SongLength from './SongLength.svelte';
	import TargetLink from './TargetLink.svelte';
	import TileFoot from './TileFoot.svelte';
	import WaySign from './WaySign.svelte';

	/**
	 * The songs to choose from. One press plays one, before one buys it; its name opens its card beside the list, with the price in full
	 * and how to get it. `hearable`: the numbers of those that can be heard here. `sample`: they are invented.
	 */
	let { content, hearable, small = {}, sample, here, chosen = null, page }: { content: SongsContent; hearable: string[]; small?: Record<string, Picture>; sample: boolean; here: string; chosen?: string | null; page: PageContext } = $props();
	const m = $derived(page.m.songs);
	collectDoubts();
	const can = $derived(new Set(hearable));
	const songs = $derived(byName(content.songs, page).map((song) => ({ ...song, ...waysTo(song.acquisition), tile: content.tiles[song.ref.id] })));
	type Song = (typeof songs)[number];
	const groups = $derived(
		[
			{ id: 'sold', title: m.sold, songs: songs.filter((s) => s.prices.length > 0) },
			{ id: 'other', title: m.notSold, songs: songs.filter((s) => s.prices.length === 0) }
		].filter((g) => g.songs.length > 0)
	);
	const found = $derived(songs.filter((s) => s.found).length);
	/** The price is no plain one, or a sale is not sure. */
	const priceState = (song: Song) => (song.prices.some((p) => p.costs?.length) ? m.priceThere : m.priceUnknown);
</script>

{#if songs.length === 0}
	<p>{m.noneHere}</p>
{:else}
	<div data-songs data-found={m.found('{n}')} data-none={m.nothing}>
		<form class="find" role="search" aria-label={m.list} action={here}>
			<input type="hidden" name="songs" value="all" />
			<label class="raw" for="song-search">{m.search}</label>
			<input type="search" id="song-search" name="q" value={content.text} maxlength={MAX_TEXT} placeholder={m.search} autocomplete="off" />
			<button aria-label={page.m.search.submit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z" /></svg></button>
		</form>
		<p class="count" role="status" data-part="found">{found === 0 ? m.nothing : m.found(String(found))}</p>
		{#if hearable.length > 0}<p class="off">{m.listOff}</p>{/if}
		{#each groups as group (group.id)}
			<section data-part="group" hidden={!group.songs.some((s) => s.found)} aria-labelledby="songs-{group.id}">
				<h2 id="songs-{group.id}">{group.title}</h2>
				<ul class="results">
					{#each group.songs as song (song.ref.id)}
						<li data-keys={JSON.stringify(song.keys)} hidden={!song.found}>
							{#if can.has(song.ref.id)}<HearButton song={song.ref} {page} />{:else}<span></span>{/if}
							<span class="called"><TargetLink target={{ state: 'resolved', ref: song.ref }} current={chosen === song.ref.id} {page} /></span>
							<span class="get">
								{#if song.tile?.price?.costs.length}<TileFoot tile={{ ...song.tile, rarity: [] }} {small} all {page} />
								{:else if song.prices.length > 0}<small>{priceState(song)}</small>
								{:else}{#each new Set(song.others.map((o) => o.method)) as method (method)}<WaySign of="way-{method}" words={page.m.method[method]} />{:else}<small>{m.wayUnknown}</small>{/each}{/if}
							</span>
							<span class="long">{#if song.song.value}<SongLength seconds={song.song.value.seconds} {page} />{/if}{#if !can.has(song.ref.id)}<small>{m.silentShort}</small>{/if}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
	{#each [sample ? m.invented : m.about, m.sellerMissing, m.season, m.listNote] as words (words)}<Aside {words} />{/each}
	<AboutPage {page} />
{/if}

<style>
	.find {
		display: flex;
		gap: 0.4rem;
		margin: 0;
	}
	.find input[type='search'] {
		flex: 1;
		min-width: 0;
		min-height: 2.75rem;
		padding-inline: 1.1rem;
		border: 1px solid var(--control);
		border-radius: 1.4rem;
		font: inherit;
	}
	.find button {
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
	.find svg {
		width: 1.4rem;
		fill: currentColor;
	}
	.count {
		margin: 0.35rem 0 0;
		text-align: end;
		font-size: 0.8125rem;
		color: var(--quiet);
	}
	.off {
		display: none;
	}
	@media (scripting: none) {
		.off {
			display: block;
		}
	}
	h2 {
		margin: 0.5rem 0 0.25rem;
		font-size: 0.875rem;
		color: var(--quiet);
	}
	.results {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* How long it is and what it costs stand in columns, so that songs can be compared. */
	.results > li:not([hidden]) {
		display: grid;
		grid-template-columns: 2.75rem minmax(0, 1fr) auto 4.25rem;
		align-items: center;
		gap: 0 0.75rem;
		margin: 0;
		padding: 0.2rem 0.5rem 0.2rem 0.2rem;
		border: 0;
		border-radius: 1.5rem;
	}
	.results > li:hover {
		background: var(--button);
	}
	.results > li:has(:global(a[aria-current])) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	.called > :global(a) {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 700;
		line-height: 1.25;
		overflow-wrap: anywhere;
		text-decoration: none;
		color: var(--ink);
	}
	.get {
		display: flex;
		justify-content: flex-end;
		gap: 0.25rem;
		min-width: 0;
	}
	.get :global(.tile-foot) {
		font-size: 0.875rem;
	}
	small {
		font-size: 0.75rem;
		color: var(--quiet);
	}
	.long {
		font-size: 0.875rem;
	}
	/* On a narrow window nothing lies open beside the list. */
	@media (max-width: 52rem) {
		:global([data-screen]:not(.chosen)) .results > li:has(:global(a[aria-current])) {
			background: none;
			box-shadow: none;
		}
	}
	[data-songs] {
		container-type: inline-size;
	}
	@container (max-width: 25rem) {
		.results > li:not([hidden]) {
			grid-template-columns: 2.75rem minmax(0, 1fr) auto;
			padding-block: 0.1rem;
		}
		/* The name has the whole width, also with large letters. */
		.called {
			grid-column: 2 / -1;
		}
		.get,
		.long {
			grid-row: 2;
			margin-block-start: -0.5rem;
			padding-block-end: 0.35rem;
		}
		.get {
			grid-column: 2;
			flex-wrap: wrap;
			justify-content: flex-start;
		}
		.long {
			grid-column: 3;
			line-height: 1;
			white-space: nowrap;
		}
	}
</style>
