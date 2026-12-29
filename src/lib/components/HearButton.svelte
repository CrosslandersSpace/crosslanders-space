<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	/** Plays a song, and stops it. The script shows it. `large`: on the card of the song. */
	let { song, large = false, page }: { song: EntityRef; large?: boolean; page: PageContext } = $props();
	const word = $derived(page.wordOf(song));
	const name = $derived(word?.text ?? page.m.unknown);
</script>

<span class={['hear', { large }]} data-play={page.m.songs.playSong} data-pause={page.m.songs.pauseSong}>
	<button type="button" hidden data-hear="/{page.locale}/songs/{song.id}" data-page={page.pathOf(song)} data-name={name} data-lang={word?.fallback} aria-label={page.m.songs.playSong.replace('{song}', () => name)}>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M8 5v14l11-7z" /><path class="stop" d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
	</button>
</span>

<style>
	.hear {
		display: grid;
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
	}
	.large {
		width: 5.5rem;
		height: 5.5rem;
	}
	button {
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--go);
		cursor: pointer;
	}
	svg {
		width: 60%;
		fill: var(--on-dark);
	}
	.stop,
	button:global([data-playing='true']) .go {
		display: none;
	}
	button:global([data-playing='true']) .stop {
		display: inline;
	}
</style>
