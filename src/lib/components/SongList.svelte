<script lang="ts">
	import starter from '../../client/songs.ts?worker&url';
	import player from '../../player/play.ts?worker&url';
	import { targetDisplay } from '../contracts/links.ts';
	import type { Slot } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { SongsContent } from '../server/read-model/songs.ts';
	import { waysTo } from '../songs/ways.ts';
	import { clockText, playerWords } from '../songs/words.ts';
	import Digits from './Digits.svelte';
	import Slots from './Slots.svelte';
	import SongControls from './SongControls.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** The place to hear a song before buying it. `hearable`: the numbers of those that can be heard here. `sample`: they are invented. */
	let { content, hearable, sample, here, page }: { content: SongsContent; hearable: string[]; sample: boolean; here: string; page: PageContext } = $props();
	const m = $derived(page.m.songs);
	const songs = $derived(
		content.songs
			.map((song) => ({ ...song, name: page.nameOf(song.ref), word: page.wordOf(song.ref), ...waysTo(song.acquisition) }))
			.sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? '').localeCompare(b.name ?? '', page.locale))
	);
	type Song = (typeof songs)[number];
	const groups = $derived(
		[
			{ id: 'sold', title: m.sold, songs: songs.filter((s) => s.prices.length > 0) },
			{ id: 'other', title: m.notSold, songs: songs.filter((s) => s.prices.length === 0) }
		].filter((g) => g.songs.length > 0)
	);
	const found = $derived(songs.filter((s) => s.found).length);
	const toPlay = (song: Song, words: string) => words.replace('{song}', () => song.word?.text ?? page.m.unknown);
	const isPlain = (slot: Slot) => slot.kind === 'target' && !slot.conditional && targetDisplay(slot.target, page.wordOf, page.pathOf).known;
</script>

<svelte:head>{#if hearable.length > 0}<script type="module" src={starter}></script>{/if}</svelte:head>
{#if songs.length === 0}
	<p>{m.noneHere}</p>
{:else}
	<div class="songs" data-songs data-play={m.playSong} data-pause={m.pauseSong} data-found={m.found('{n}')} data-none={m.nothing}>
		<p class="lead">{m.lead}</p>
		<form class="find" role="search" action={here} data-part="find">
			<input type="hidden" name="songs" value="all" />
			<label class="field"><span class="raw">{m.search}</span><input type="search" name="q" value={content.text} maxlength={MAX_TEXT} placeholder={m.search} autocomplete="off" /></label>
			<button>{page.m.search.submit}</button>
		</form>
		<p role="status" data-part="found">{found === 0 ? m.nothing : m.found(String(found))}</p>
		{#if hearable.length > 0}<p data-part="off">{m.listOff}</p>{/if}
		{#each groups as group (group.id)}
			<section data-part="group" hidden={!group.songs.some((s) => s.found)} aria-labelledby="songs-{group.id}">
				<h2 id="songs-{group.id}">{group.title}</h2>
				<ul class="rows">
					{#each group.songs as song (song.ref.id)}
						<li data-keys={JSON.stringify(song.keys)} hidden={!song.found}>
							<div class="hear">
								{#if hearable.includes(song.ref.id)}
									<button
										type="button"
										hidden
										data-hear="/{page.locale}/songs/{song.ref.id}"
										data-page={page.pathOf(song.ref)}
										data-name={song.word?.text ?? page.m.unknown}
										data-lang={song.word?.fallback}
										aria-label={toPlay(song, m.playSong)}
									>
										<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M8 5v14l11-7z" /><path class="stop" d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
									</button>
								{/if}
							</div>
							<div class="what">
								<h3><TargetLink target={{ state: 'resolved', ref: song.ref }} {page} /></h3>
								{#if song.song.value}<span class="long"><span class="raw">{m.lengthWord}</span> {clockText(song.song.value.seconds)}</span>{/if}
								{#if !hearable.includes(song.ref.id)}<span class="long">{m.silentShort}</span>{/if}
							</div>
							<div class="get">
								{#each song.prices as { costs, via }, i (i)}
									<p>
										<span class="raw">{m.price}:</span>
										{#if costs?.length && costs.every(isPlain)}
											{#each costs as slot, n (n)}
												{n > 0 ? ' + ' : ''}<span class="cost">{#if slot.kind === 'target' && slot.target.state === 'resolved'}<WordText word={page.wordOf(slot.target.ref)!} {page} />{/if} <b><Digits text={quantityText(slot.quantity, page.m)} {page} /></b></span>
											{/each}
										{:else if !costs}<span class="unknown">{m.priceUnknown}</span>{/if}
										{#if via.state === 'resolved'}<span class="seller">{m.seller}: <TargetLink target={via} {page} /></span>{/if}
									</p>
									{#if costs?.length && !costs.every(isPlain)}<Slots slots={costs} prefix="price-{song.ref.id}-{i}" {page} />{/if}
								{/each}
								{#if song.others.length > 0}
									<p class="other">
										{#if song.prices.length > 0}{m.orElse}: {/if}{#each song.others as { method, via, level }, i (i)}{i > 0 ? page.m.search.between : ''}{page.m.method[method]}{via.state === 'resolved' ? ' ' : ''}{#if via.state === 'resolved'}<TargetLink target={via} {page} />{/if}{#if level !== null}{` (${page.m.level} ${level})`}{/if}{/each}
									</p>
								{/if}
								{#if song.acquisition.length === 0}<p class="unknown">{m.noWay}</p>{/if}
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		<div class="bar" data-part="bar" hidden></div>
		<template data-part="one">
			<section class="song" aria-label={m.player} data-song="" {...playerWords(m, player)}>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the song -->
				<p class="now"><a data-part="name" href={here}>{m.title}</a></p>
				<p data-part="status" role="status"></p>
				<SongControls brief m={page.m} />
			</section>
		</template>
		<details class="sure">
			<summary>{m.sure}</summary>
			<ul>
				<li>{sample ? m.invented : m.about}</li>
				<li>{m.sellerMissing}</li>
				<li>{m.season}</li>
				<li>{m.listNote}</li>
			</ul>
		</details>
	</div>
{/if}

<style>
	.lead {
		font-size: 1.15rem;
	}
	.find {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		max-width: 34rem;
	}
	.field {
		flex: 1 1 10rem;
		min-width: 0;
	}
	.field input {
		width: 100%;
		border: 1px solid var(--control);
		border-radius: 1.5rem;
		padding-inline: 1.1rem;
	}
	.find :is(input, button) {
		min-height: 2.75rem;
		font: inherit;
	}
	.find button {
		padding: 0.25rem 1.25rem;
		border: 0;
		border-radius: 1.5rem;
		color: var(--on-dark);
		background: var(--go);
		font-weight: 700;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows > li:not([hidden]) {
		display: grid;
		grid-template-columns: 3.25rem minmax(0, 1fr) minmax(0, 1.3fr);
		gap: 0.25rem 0.9rem;
		align-items: center;
		padding: 0.6rem 0;
		border-top: 1px solid var(--line);
	}
	.hear button {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border: 0;
		border-radius: 50%;
		background: var(--go);
		cursor: pointer;
	}
	.hear button[hidden] {
		display: none;
	}
	.hear svg {
		width: 1.75rem;
		fill: var(--on-dark);
	}
	.stop,
	.hear button:global([data-playing='true']) .go {
		display: none;
	}
	.hear button:global([data-playing='true']) .stop {
		display: inline;
	}
	h3 {
		font-size: 1.1rem;
		margin: 0;
	}
	.what .long {
		color: var(--quiet);
	}
	.get p {
		margin: 0;
	}
	/* In one piece where there is room for it. */
	.cost {
		display: inline-block;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
	.seller {
		display: block;
	}
	.other {
		color: var(--quiet);
	}
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 2;
		max-height: 70vh;
		overflow-y: auto;
		background: var(--page);
		border: 1px solid var(--line);
		border-radius: 1rem 1rem 0 0;
		padding: 0.4rem 1rem 0;
		box-shadow: 0 -0.3rem 0 var(--shadow);
	}
	.now {
		margin: 0;
		font-weight: 700;
	}
	.bar p {
		flex: 1 1 8rem;
		margin: 0;
	}
	.bar p:empty {
		display: none;
	}
	.song {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
	}
	.sure {
		margin-top: 1.5rem;
	}
	summary {
		min-height: 2.75rem;
		line-height: 2.75rem;
		cursor: pointer;
	}
	@media (max-width: 40rem) {
		.rows > li:not([hidden]) {
			grid-template-columns: 3.25rem minmax(0, 1fr);
		}
		.get {
			grid-column: 2;
		}
	}
</style>
