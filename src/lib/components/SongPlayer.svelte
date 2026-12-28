<script lang="ts">
	import starter from '../../client/listen.ts?worker&url';
	import player from '../../player/play.ts?worker&url';
	import type { PageContext } from '../page-context.ts';
	import type { Hearable } from '../server/assets/songs.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import { clockText, playerWords } from '../songs/words.ts';
	import ClaimState from './ClaimState.svelte';
	import SongControls from './SongControls.svelte';
	import SongWays from './SongWays.svelte';

	/** A song: the player, and beside it what it costs. `hearable` null: this site has no notes of it. */
	let { item, hearable, page }: { item: ItemPage; hearable: Hearable | null; page: PageContext } = $props();
	const t = $derived(page.m.songs);
	const facts = $derived(item.song?.value ?? null);
	/** Of the pages of the lists that are open; the rest of a long list is below. */
	const ways = $derived(item.acquisition.flatMap((g) => g.rows));
</script>

<svelte:head>{#if hearable}<script type="module" src={starter}></script>{/if}</svelte:head>
<section
	class="card song"
	aria-labelledby="song-title"
	data-song={hearable && `/${page.locale}/songs/${item.id}`}
	{...hearable && playerWords(t, player)}
>
	<h2 id="song-title">{t.title}</h2>
	{#if hearable}
		<p data-part="off">{t.off}</p>
		<button type="button" data-part="open" hidden>{t.open}</button>
		<p data-part="status" role="status"></p>
		<SongControls m={page.m} />
	{:else}
		<p>{t.silent}</p>
	{/if}
	{#if facts}
		<ul>
			<li>{t.length(clockText(facts.seconds))}</li>
			<li>{t.pace(Math.round(facts.beatsPerMinute), facts.tempoChanges)}</li>
			<li>{t.partsOf}: {[...new Set(facts.parts.map((p) => t.part[p.part]))].join(page.m.search.between)}</li>
		</ul>
		{#if hearable && facts.parts.some((p) => p.part === 'special')}<p class="note">{t.special}</p>{/if}
	{:else if item.song}
		<ClaimState block claim={item.song} {page} />
	{/if}
	<h3>{t.before}</h3>
	<SongWays {ways} condition={item.purchaseCondition ?? []} {page} />
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an address on this page -->
	{#if ways.length > 0}<p class="links"><a href="#part-ways">{t.more}</a></p>{/if}
	{#if hearable}<p class="note">{hearable.sample ? t.invented : t.about}</p>{/if}
</section>
