<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import Fold from './Fold.svelte';

	/** The rest of a song, among the details of its card: how fast it is, its parts, and what one can set while it plays. The script puts that here from the player (`data-player-fine`), and takes it along when the song goes on elsewhere. */
	let { item, page }: { item: ItemPage; page: PageContext } = $props();
	const t = $derived(page.m.songs);
	const facts = $derived(item.song?.value ?? null);
	const parts = $derived([...new Set((facts?.parts ?? []).map((p) => t.part[p.part]))].join(page.m.search.between));
</script>

{#if facts}
	<Fold title={t.partsTitle}>
		<p>{t.pace(Math.round(facts.beatsPerMinute), facts.tempoChanges)}</p>
		<p>{t.partsOf}: {parts}</p>
		<div class="song" data-player-fine="/{page.locale}/songs/{item.id}" hidden></div>
	</Fold>
{/if}

<style>
	p {
		margin: 0.2rem 0;
	}
	/* It is open here, so there is nothing to press. */
	div :global(summary) {
		display: none;
	}
</style>
