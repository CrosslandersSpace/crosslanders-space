<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';

	/** The first quests one at a time, at the place of the first steps on the island. The script fills it when the place is opened. */
	let { locale, m: all }: { locale: Locale; m: Messages } = $props();
	const m = $derived(all.firstSteps);
	const root = $derived(resolve('/[locale]', { locale }));
</script>

<div class="shelf" data-shelf="start" data-from="{root}/shelf/start" data-loading={m.shelf.loading} data-failed={m.shelf.failed} hidden>
	<p class="state" data-part="state" role="status"></p>
	<div data-part="filled" hidden>
		<div class="card" data-part="card" data-at={m.shelf.at('{at}', '{all}')} aria-live="polite">
			<p class="quiet" data-part="at"></p>
			<div data-line><h3 data-part="name">{m.shelf.title}</h3></div>
			<p data-line data-part="todo"></p>
			<p data-line><b>{m.shelf.giver}:</b> <span data-part="giver"></span></p>
			<div class="needs" data-line><b>{m.needs}:</b> <ul data-part="needs"></ul></div>
			<p class="quiet" data-part="waits" hidden>{m.shelf.waits}</p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the step -->
			<p><a data-part="page" href="{root}/guide/start">{m.shelf.whole}</a></p>
		</div>
		<div class="turn" role="group" aria-label={m.shelf.title}>
			<button type="button" data-part="before">{m.shelf.before}</button>
			<button type="button" data-part="next">{m.shelf.next}</button>
		</div>
	</div>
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
	.card {
		margin: 0 0 0.6rem;
		padding: 0.9rem 1.5rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.state:empty {
		display: none;
	}
	.card {
		min-height: 6rem;
		overflow-y: auto;
	}
	h3 {
		margin: 0 0 0.3rem;
		font-size: 1.15rem;
	}
	.card p {
		margin: 0 0 0.3rem;
	}
	.quiet {
		color: var(--ink-quiet);
	}
	.needs ul {
		display: inline;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.needs :global(li) {
		display: inline-block;
		margin-right: 0.8rem;
	}
	.card a {
		display: inline-block;
		min-height: 2.75rem;
		line-height: 2.75rem;
	}
	.turn {
		display: flex;
		justify-content: center;
		gap: 0.6rem;
		flex: none;
		margin-bottom: 0.6rem;
	}
	button {
		min-height: 2.75rem;
		padding: 0.4rem 1.3rem;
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
	button:global([aria-disabled='true']) {
		color: var(--ink-quiet);
		box-shadow: none;
		cursor: default;
	}
</style>
