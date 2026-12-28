<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { CurrencyEntry } from '../server/read-model/currency.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';

	/** One currency in the list of them. `twin`: another one here has the same name. */
	let { entry, twin, page }: { entry: CurrencyEntry; twin: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const word = $derived(page.wordOf(entry.ref));
	const ways = $derived([...entry.ways.map((w) => m.method[w]), ...(entry.sold ? [m.systems.sections.sales] : [])]);
</script>

<li>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
	<a href="/{page.locale}/{viewById('G06').path}?list={entry.ref.id}"><GameText {word} otherwise={m.gap.no_text} {page} /></a>
	{#if word === null || twin}<span class="unknown">{m.systems.numberHere(entry.ref.id)}</span>{/if}
	<p><Digits text={m.filter.currency.takenBy(entry.shops)} {page} /></p>
	<p>{m.acquisition}: {#if ways.length > 0}{ways.join(m.search.between)}{:else}<span class="unknown">{m.unknown}</span>{/if}</p>
</li>
