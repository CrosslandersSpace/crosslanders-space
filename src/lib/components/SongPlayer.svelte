<script lang="ts">
	import starter from '../../client/listen.ts?worker&url';
	import player from '../../player/play.ts?worker&url';
	import type { PageContext } from '../page-context.ts';
	import type { Hearable } from '../server/assets/songs.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import { clockText } from '../songs/words.ts';
	import ClaimState from './ClaimState.svelte';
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
	data-player={hearable && player}
	data-loading={t.loading}
	data-failed={t.failed}
	data-play={t.play}
	data-pause={t.pause}
	data-instrument={t.instrument}
	data-getting={t.getting}
	data-missing={t.missing}
	data-parts={JSON.stringify(t.part)}
>
	<h2 id="song-title">{t.title}</h2>
	{#if hearable}
		<p data-part="off">{t.off}</p>
		<button type="button" data-part="open" hidden>{t.open}</button>
		<p data-part="status" role="status"></p>
		<div data-part="player" hidden>
			<div class="steps">
				<button type="button" data-part="play">{t.play}</button>
				<button type="button" data-part="solo" aria-pressed="true">{t.solo}</button>
				<button type="button" data-part="all" aria-pressed="false">{t.all}</button>
			</div>
			<label>{t.position} <span data-part="now"></span><input type="range" min="0" step="0.1" value="0" data-part="seek" /></label>
			<label>{t.volume} <span data-part="loud">100%</span><input type="range" min="0" max="100" step="5" value="100" data-part="volume" /></label>
			<label>{t.speed} <span data-part="rate">100%</span><input type="range" min="50" max="150" step="5" value="100" data-part="speed" /></label>
			<fieldset>
				<legend>{t.partsTitle}</legend>
				<div data-part="rows"></div>
			</fieldset>
			<template data-part="row">
				<div class="row"><label><input type="checkbox" /> <span data-name></span></label><select></select><span class="note" role="status"></span></div>
			</template>
		</div>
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
