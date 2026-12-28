<script lang="ts">
	import { filterQuery } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ChosenCurrency, CurrencyList } from '../server/read-model/read.ts';
	import Choices from './Choices.svelte';
	import CurrencyBrief from './CurrencyBrief.svelte';
	import TargetLink from './TargetLink.svelte';

	let {
		lists,
		selected,
		here,
		keep = '',
		page
	}: { lists: CurrencyList[]; selected: ChosenCurrency | null; here: string; keep?: string; page: PageContext } = $props();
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
	{#if selected.brief}
		<CurrencyBrief brief={selected.brief} sold={selected.sold} {page} />
	{:else if selected.sold}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
		<p class="links"><a href={here + filterQuery('sales', { text: '', way: null, marks: [`gives:${selected.key}`] })}>{m.filter.soldFor}</a></p>
	{/if}
{/if}
