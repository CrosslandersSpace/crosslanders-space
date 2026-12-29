<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import { waysTo } from '../songs/ways.ts';
	import Aside from './Aside.svelte';

	/** What is not known of a song and of its price, and what one hears. It stands with all that a card is not sure of. */
	let { item, sample, page }: { item: ItemPage; /** The song is invented. null: it cannot be heard here. */ sample: boolean | null; page: PageContext } = $props();
	const t = $derived(page.m.songs);
	const ways = $derived(item.acquisition.flatMap((g) => g.rows));
	const prices = $derived(waysTo(ways).prices);
</script>

{#if sample !== null}
	<Aside words={sample ? t.invented : t.about} />
	{#if item.song?.value?.parts.some((p) => p.part === 'special')}<Aside words={t.special} />{/if}
{/if}
<Aside words={ways.length === 0 ? t.noWay : t.season} />
{#if ways.length > 0 && prices.length === 0}<Aside words={t.noPrice} />{/if}
{#if prices.some((p) => p.via.state !== 'resolved')}<Aside words={t.sellerUnknown} />{/if}
