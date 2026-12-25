<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { CurrencyList } from '../server/read-model/read.ts';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';

	let {
		lists,
		selected,
		here,
		page
	}: { lists: CurrencyList[]; selected: CurrencyList | null; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const wordOf = ({ currency }: CurrencyList) =>
		currency.state === 'resolved' ? page.wordOf(currency.ref) : null;
	const gapOf = ({ currency }: CurrencyList) =>
		m.gap[currency.state === 'resolved' ? 'no_text' : currency.state];
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<nav aria-label={m.byCurrency}>
	<details>
		<summary>{m.byCurrency}</summary>
		<ul>
			<li><a href={here} aria-current={selected ? undefined : 'page'}>{m.allMerchants}</a></li>
			{#each lists as list (list.key)}
				<li>
					<a
						href="{here}?list={list.key}"
						aria-current={list.key === selected?.key ? 'page' : undefined}
						
						><GameText word={wordOf(list)} otherwise={gapOf(list)} {page} /> ({list.shops})</a
					>
				</li>
			{/each}
		</ul>
	</details>
</nav>
{#if selected}
	<p>{m.currency}: <TargetLink target={selected.currency} {page} /></p>
	{#if selected.currency.state === 'resolved'}<p>{m.currencyNote}</p>{/if}
{/if}
