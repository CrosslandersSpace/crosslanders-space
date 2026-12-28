<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';

	/** The articles about the world with their first words, at the place of the world on the island. The script fills it when the place is opened. */
	let { locale, m }: { locale: Locale; m: Messages } = $props();
	const root = $derived(resolve('/[locale]', { locale }));
</script>

<div class="shelf" data-shelf="world" data-from="{root}/shelf/world" data-loading={m.articles.shelfLoading} data-failed={m.articles.shelfFailed} hidden>
	<p class="state" data-part="state" role="status"></p>
	<div data-part="filled" hidden><ul data-part="rows"></ul></div>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the article -->
	<template data-part="row"><li><h3><a data-part="title" href="{root}/guide/world">{m.articles.allArticles}</a></h3><p data-part="text"></p><small>{m.articles.noSpoilers}</small></li></template>
</div>

<style>
	.shelf:not([hidden]),
	.shelf > div:not([hidden]) {
		display: flex;
		flex-direction: column;
		flex: 0 1 auto;
		min-height: 0;
	}
	.shelf {
		width: 100%;
	}
	.state:not(:empty),
	.shelf :global(li) {
		padding: 0.7rem 1.3rem;
		border-radius: 1.4rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	.state:not(:empty) {
		margin: 0 0 0.6rem;
	}
	.state:empty {
		display: none;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: 0.6rem;
		min-height: 6rem;
		margin: 0;
		padding: 0 0 0.6rem;
		overflow-y: auto;
		list-style: none;
	}
	h3 {
		margin: 0;
		font-size: 1.05rem;
	}
	h3 a {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
	}
	p {
		margin: 0;
	}
	small {
		color: var(--ink-quiet);
	}
</style>
