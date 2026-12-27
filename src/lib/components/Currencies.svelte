<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { CurrencyList } from '../server/read-model/read.ts';
	import Choices from './Choices.svelte';
	import TargetLink from './TargetLink.svelte';

	let {
		lists,
		selected,
		here,
		keep = '',
		page
	}: { lists: CurrencyList[]; selected: CurrencyList | null; here: string; keep?: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const choices = $derived(
		lists.map(({ key, currency, shops }) => ({
			key,
			word: currency.state === 'resolved' ? page.wordOf(currency.ref) : null,
			otherwise: m.gap[currency.state === 'resolved' ? 'no_text' : currency.state],
			count: shops
		}))
	);
</script>

<Choices label={m.byCurrency} all={m.allMerchants} {choices} selected={selected?.key ?? null} {here} {keep} {page} />
{#if selected}
	<p>{m.currency}: <TargetLink target={selected.currency} {page} /></p>
	{#if selected.currency.state === 'resolved'}<p>{m.currencyNote}</p>{/if}
{/if}
