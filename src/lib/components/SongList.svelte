<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { SongsContent } from '../server/read-model/songs.ts';
	import { clockText } from '../songs/words.ts';
	import SongWays from './SongWays.svelte';
	import TargetLink from './TargetLink.svelte';

	/** All songs, with what one wants to know before choosing. `hearable`: the numbers of those that can be heard here. */
	let { content, hearable, here, page }: { content: SongsContent; hearable: string[]; here: string; page: PageContext } = $props();
	const m = $derived(page.m.songs);
	const songs = $derived(
		content.songs
			.map((song) => ({ ...song, name: page.nameOf(song.ref) }))
			.sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? '').localeCompare(b.name ?? '', page.locale))
	);
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
<p class="links"><a href={here}>{page.m.search.items}</a></p>
{#if songs.length === 0}
	<p>{m.noneHere}</p>
{:else}
	<p class="note">{m.listNote}</p>
	<p>{m.count(songs.length)}</p>
	{#each songs as { ref, song, acquisition } (ref.id)}
		<section class="card">
			<h2><TargetLink target={{ state: 'resolved', ref }} {page} /></h2>
			<p>
				{#if song.value}{m.length(clockText(song.value.seconds))}{:else}<span class="unknown">{page.m.unknown}</span>{/if}{#if hearable.includes(ref.id)}{` · ${m.canHear}`}{/if}
			</p>
			<SongWays ways={acquisition} brief {page} />
		</section>
	{/each}
{/if}
