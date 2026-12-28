<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';

	/** A few questions with a short answer of this site, at the place of the questions on the island. The script fills it when the place is opened. */
	let { locale, m: all }: { locale: Locale; m: Messages } = $props();
	const m = $derived(all.questions);
	const root = $derived(resolve('/[locale]', { locale }));
</script>

<div class="shelf" data-shelf="questions" data-from="{root}/shelf/questions" data-loading={m.shelfLoading} data-failed={m.shelfFailed} hidden>
	<p class="state" data-part="state" role="status"></p>
	<div data-part="filled" hidden>
		<div class="said" role="status">
			<div class="answer" data-part="answer" hidden>
				<h3 data-part="asked">{m.title}</h3>
				<p data-part="said"></p>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the answer -->
				<p class="from">{m.byUs} <a data-part="page" href="{root}/community/questions">{m.whole}</a></p>
			</div>
		</div>
		<ul data-part="rows"></ul>
	</div>
	<template data-part="row"><li><button type="button" aria-pressed="false">{m.title}</button></li></template>
</div>

<style>
	.shelf:not([hidden]),
	.shelf > div:not([hidden]) {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.shelf {
		flex: 0 1 auto;
		width: 100%;
		min-height: 0;
	}
	.state:not(:empty),
	.answer {
		margin: 0 0 0.85rem;
		padding: 1rem 1.6rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.state:empty {
		display: none;
	}
	/* The answer and the questions are one box: on a small screen it scrolls as a whole. */
	.shelf > div {
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.shelf > div > * {
		flex: none;
	}
	h3 {
		margin: 0 0 0.3rem;
		font-size: 1.05rem;
	}
	.answer p {
		margin: 0;
	}
	.from {
		color: var(--ink-quiet);
	}
	.from a {
		display: inline-block;
		min-height: 2.75rem;
		line-height: 2.75rem;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin: 0;
		padding: 0 0 0.25rem;
		list-style: none;
	}
	button {
		min-height: 2.75rem;
		padding: 0.4rem 1.1rem;
		border: 0;
		border-radius: 1.5rem;
		font: inherit;
		font-weight: 700;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
	button:global([aria-pressed='true']) {
		color: var(--on-dark);
		background: var(--ink);
	}
</style>
