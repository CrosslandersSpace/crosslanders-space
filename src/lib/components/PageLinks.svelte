<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { Paging } from '../server/read-model/read.ts';

	let {
		paging,
		label,
		hrefOf,
		m
	}: { paging: Paging; label: string; hrefOf: (page: number) => string; m: Messages } = $props();
	/** Neighbours, steps of ten and both ends: a list can have more than a hundred pages. */
	const numbers = $derived(
		[1, paging.page - 10, paging.page - 1, paging.page, paging.page + 1, paging.page + 10, paging.pages]
			.filter((n, i, all) => n >= 1 && n <= paging.pages && all.indexOf(n) === i)
			.sort((a, b) => a - b)
	);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#if paging.pages > 1}
	<nav class="paging" aria-label="{m.pages}: {label}">
		{#if paging.page > 1}<a href={hrefOf(paging.page - 1)} rel="prev">{m.previous}</a>{/if}
		{#each numbers as n (n)}
			{#if n === paging.page}
				<strong aria-current="page">{n} / {paging.pages}</strong>
			{:else}
				<a href={hrefOf(n)} aria-label={m.pageNumber(n)}>{n}</a>
			{/if}
		{/each}
		{#if paging.page < paging.pages}<a href={hrefOf(paging.page + 1)} rel="next">{m.next}</a>{/if}
	</nav>
{/if}
