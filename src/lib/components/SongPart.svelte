<script lang="ts">
	import starter from '../../client/songs.ts?worker&url';
	import player from '../../player/play.ts?worker&url';
	import type { PageContext } from '../page-context.ts';
	import { playerWords } from '../songs/words.ts';
	import SongControls from './SongControls.svelte';

	/**
	 * What every part of a page needs in which a song can be heard: the script, and the player that it puts into the slot of
	 * the song (`data-player-slot`), or into the one of the list, which has no song of its own.
	 */
	let { slot, page }: { slot: string; page: PageContext } = $props();
	const m = $derived(page.m.songs);
</script>

<svelte:head><script type="module" src={starter}></script></svelte:head>
<div class="slot" data-player-slot={slot} hidden></div>
<template data-part="one">
	<section class="song" aria-label={m.player} data-song="" {...playerWords(m, player)}>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the song -->
		<p class="now"><a data-part="name" href="/{page.locale}">{m.title}</a></p>
		<p data-part="status" role="status"></p>
		<SongControls brief m={page.m} />
	</section>
</template>

<style>
	.slot {
		width: 100%;
	}
	.song {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		min-height: 3.5rem;
	}
	.song p {
		flex: 1 1 8rem;
		margin: 0;
	}
	.song p:empty {
		display: none;
	}
	.song:global([data-own]) .now,
	.song:global([data-own]) :global([data-part='play']) {
		display: none;
	}
	.now {
		font-weight: 700;
	}
	.now a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
</style>
