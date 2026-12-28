<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';

	/** The first quests one at a time, at the place of the first steps on the island. The script fills it when the place is opened. */
	let { locale, who, m: all }: { locale: Locale; /** Who tells it. */ who: string; m: Messages } = $props();
	const m = $derived(all.firstSteps);
	const root = $derived(resolve('/[locale]', { locale }));
</script>

<div class="shelf" data-shelf="start" data-at={m.shelf.at('{at}', '{all}')} data-from="{root}/shelf/start" data-loading={m.shelf.loading} data-failed={m.shelf.failed} hidden>
	<p class="state" data-part="state" role="status"></p>
	<div data-part="filled" hidden>
		<div class="bubble">
			<b class="who">{who}</b>
			<div class="top">
				<span class="quiet" data-part="at"></span>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the script gives it the address of the step -->
				<a data-part="page" href="{root}/guide/start">{m.shelf.whole}</a>
			</div>
			<!-- The browser lets the keyboard scroll it. -->
			<div class="card" data-part="card" aria-live="polite">
				<div data-line><h3 data-part="name">{m.shelf.title}</h3></div>
				<p data-line data-part="todo"></p>
				<p data-line><b>{m.shelf.giver}:</b> <span data-part="giver"></span></p>
				<div class="needs" data-line><b>{m.needs}:</b> <ul data-part="needs"></ul></div>
				<p class="quiet" data-part="waits" hidden>{m.shelf.waits}</p>
			</div>
			<div class="turn" role="group" aria-label={m.shelf.title}>
				<button type="button" data-part="before">{m.shelf.before}</button>
				<button type="button" data-part="next">{m.shelf.next}</button>
			</div>
		</div>
	</div>
</div>

<style>
	.shelf:not([hidden]),
	.shelf > div:not([hidden]),
	.bubble {
		display: flex;
		flex-direction: column;
		flex: 0 1 auto;
		min-height: 0;
	}
	.shelf {
		width: 100%;
	}
	.state:not(:empty),
	.bubble {
		margin: 0;
		padding: 0.7rem 1.5rem 0.8rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.state:empty {
		display: none;
	}
	.who {
		align-self: start;
		margin: -1.7rem 0 0 -0.3rem;
		padding: 0.15rem 1rem;
		border-radius: 1.2rem;
		font-size: 0.95rem;
		color: var(--on-dark);
		background: var(--go);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		column-gap: 1rem;
	}
	.top a {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
	}
	.card {
		min-height: 3.5rem;
		overflow-y: auto;
	}
	h3 {
		margin: 0 0 0.2rem;
		font-size: 1.15rem;
	}
	.card p {
		margin: 0 0 0.2rem;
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
	.turn {
		display: flex;
		justify-content: center;
		gap: 0.6rem;
		flex: none;
		margin-top: 0.5rem;
	}
	button {
		min-height: 2.75rem;
		padding: 0.3rem 1.3rem;
		border: 0;
		border-radius: 1.5rem;
		font: inherit;
		font-weight: 700;
		color: var(--ink);
		background: var(--chosen);
		cursor: pointer;
	}
	button:global([data-part='next']) {
		color: var(--on-dark);
		background: var(--ink);
	}
	button:global([aria-disabled='true']) {
		color: var(--ink-quiet);
		background: none;
		cursor: default;
	}
	@media (max-width: 52rem) {
		.bubble {
			padding: 0.4rem 1.1rem 0.6rem;
		}
		.who {
			margin-top: 0;
		}
		.top a {
			font-size: 0.88rem;
		}
		.turn {
			margin-top: 0.3rem;
		}
	}
</style>
