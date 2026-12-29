<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import ClaimState from './ClaimState.svelte';
	import HearButton from './HearButton.svelte';
	import SongLength from './SongLength.svelte';
	import SongPart from './SongPart.svelte';

	/** A song on its card: one large button, and how long it is. What it costs and how to get it stands on the same card. `hearable` false: this site has no notes of it. `low`: something else has the large place, and what the card says stands right below. */
	let { item, hearable, picture = null, low = false, page }: { item: ItemPage; hearable: boolean; picture?: Picture | null; low?: boolean; page: PageContext } = $props();
	const t = $derived(page.m.songs);
	const facts = $derived(item.song?.value ?? null);
	const parts = $derived([...new Set((facts?.parts ?? []).map((p) => t.part[p.part]))].join(page.m.search.between));
</script>

<section class="tune" aria-labelledby="song-title">
	<h2 class="raw" id="song-title">{t.title}</h2>
	<div class={['first', { low }]}>
		{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}
		{#if hearable}<HearButton song={{ type: 'item', id: item.id }} large={!low} {page} />{/if}
		<div class="what">
			{#if facts}
				<p class="length"><SongLength seconds={facts.seconds} {page} /></p>
				<p class="fine">{t.pace(Math.round(facts.beatsPerMinute), facts.tempoChanges)}</p>
				<p class="fine"><span class="raw">{t.partsOf}: </span>{parts}</p>
			{:else if item.song}<ClaimState block claim={item.song} {page} />{/if}
			{#if !hearable}<p>{t.silent}</p>{/if}
		</div>
	</div>
	{#if hearable}
		<p class="off">{t.off}</p>
		<SongPart slot="/{page.locale}/songs/{item.id}" {page} />
	{/if}
</section>

<style>
	.first {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem 1.25rem;
	}
	.low {
		flex-wrap: nowrap;
		justify-content: flex-start;
	}
	.first img {
		width: clamp(4.5rem, 16svh, 8rem);
		height: auto;
		aspect-ratio: 1;
		object-fit: contain;
	}
	.what {
		flex: 0 1 auto;
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.length {
		font-size: 1.25rem;
		font-weight: 700;
	}
	.fine {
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
</style>
