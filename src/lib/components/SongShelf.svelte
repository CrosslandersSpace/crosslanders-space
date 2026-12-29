<script lang="ts">
	import { resolve } from '$app/paths';
	import starter from '../../client/shelves.ts?worker&url';
	import player from '../../player/play.ts?worker&url';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import { playerWords } from '../songs/words.ts';
	import SongControls from './SongControls.svelte';

	/** The songs that can be heard, at the place of the songs on the island. The script fills it when the place is opened. */
	let { locale, m: all }: { locale: Locale; m: Messages } = $props();
	const m = $derived(all.songs);
	const root = $derived(resolve('/[locale]', { locale }));
</script>

<!-- It also brings the steps of a talk, and lays the list of the items into its place. -->
<svelte:head><script type="module" src={starter}></script></svelte:head>
<div
	class="shelf"
	data-shelf="songs"
	data-from="{root}/shelf/songs"
	data-hear-at="{root}/songs/{'{id}'}"
	data-loading={m.shelfLoading}
	data-failed={m.shelfFailed}
	data-play={m.playSong}
	data-pause={m.pauseSong}
	data-found={m.found('{n}')}
	data-none={m.nothing}
	hidden
>
	<p class="state" data-part="state" role="status"></p>
	<div class="filled" data-part="filled" hidden>
		<div class="find" role="search" aria-label={m.list}>
			<label><span class="raw">{m.search}</span><input type="search" maxlength={MAX_TEXT} placeholder={m.search} autocomplete="off" /></label>
			<span role="status" data-part="found"></span>
		</div>
		<ul data-part="rows"></ul>
		<div class="bar" data-part="bar" hidden></div>
	</div>
	<template data-part="row">
		<li>
			<button type="button" data-hear="" aria-label={m.play}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M8 5v14l11-7z" /><path class="stop" d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
			</button>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the song -->
			<a class="title" data-part="title" href={root}>{m.title}</a>
			<span class="get" data-part="get"></span>
		</li>
	</template>
	<template data-part="one">
		<section aria-label={m.player} data-song="" {...playerWords(m, player)}>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the song -->
			<p class="now"><a data-part="name" href={root}>{m.title}</a></p>
			<p data-part="status" role="status"></p>
			<SongControls brief m={all} />
		</section>
	</template>
</div>

<style>
	.shelf:not([hidden]) {
		display: flex;
	}
	.shelf {
		flex: 0 1 auto;
		flex-direction: column;
		width: 100%;
		min-height: 0;
		max-height: max(20rem, 48svh);
		padding: 0.6rem 1rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* The greeting is away then, so the list can have its room. */
	.shelf:has(.bar:not([hidden])) {
		max-height: none;
	}
	p {
		margin: 0;
	}
	.state:empty {
		display: none;
	}
	/* Only the list gives way: the search above it and the player below it stay in the window. */
	.filled:not([hidden]) {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.find {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.9rem;
		padding-bottom: 0.5rem;
	}
	label {
		flex: 1 1 7rem;
		min-width: 0;
	}
	input[type='search'] {
		width: 100%;
		min-height: 2.75rem;
		padding-inline: 1.1rem;
		border: 1px solid var(--control);
		border-radius: 1.5rem;
		font: inherit;
	}
	ul {
		flex: 1 1000 auto;
		min-height: 4rem;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		scrollbar-width: thin;
		overscroll-behavior: contain;
		list-style: none;
	}
	li:not([hidden]) {
		display: grid;
		grid-template-columns: 2.75rem minmax(0, 1fr) minmax(0, auto);
		align-items: center;
		gap: 0 0.75rem;
		padding: 0.3rem 0;
		border-top: 1px solid var(--line);
	}
	.title {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 700;
	}
	.get {
		color: var(--ink-quiet);
	}
	li button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 0;
		border-radius: 50%;
		background: var(--go);
		cursor: pointer;
	}
	.shelf li svg {
		width: 1.5rem;
		fill: var(--on-dark);
	}
	.stop,
	li button:global([data-playing='true']) .go {
		display: none;
	}
	li button:global([data-playing='true']) .stop {
		display: inline;
	}
	.bar {
		flex: 0 1 auto;
		min-height: 3.5rem;
		overflow-y: auto;
		scrollbar-width: thin;
		padding-top: 0.4rem;
		border-top: 2px solid var(--line);
	}
	.bar :global(section) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
	}
	.bar :global(p) {
		flex: 1 1 8rem;
	}
	.bar :global(p:empty) {
		display: none;
	}
	.now {
		font-weight: 700;
	}
	@media (max-width: 30rem) {
		li:not([hidden]) {
			grid-template-columns: 2.75rem minmax(0, 1fr);
		}
		.get {
			grid-column: 2;
		}
	}
</style>
