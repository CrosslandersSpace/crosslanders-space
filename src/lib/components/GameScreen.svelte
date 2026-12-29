<script lang="ts">
	import type { Snippet } from 'svelte';
	import { collectDoubts } from '../doubts.ts';

	/**
	 * One screen of the game: it fills the window, the place stands behind it, and only what lies in it moves.
	 * `form`: a menu (list, thing, facts) or a talk. `title`: a heading for screen readers, if the content has none that all see.
	 * `back`: one step back. `chosen`: of a menu, a thing stands in the middle.
	 * `wide`: what is said of the thing is a table, and has half of a wide window.
	 * `away`: the step back leaves this menu, so it is in sight on a wide window too.
	 */
	let {
		form,
		title,
		back = null,
		chosen = false,
		away = false,
		wide = false,
		children
	}: { form: 'menu' | 'talk'; title?: string; back?: { href: string; words: string } | null; chosen?: boolean; away?: boolean; wide?: boolean; children: Snippet } = $props();
	collectDoubts();
</script>

<div class={['screen', form, { chosen, wide }]} data-screen={form} data-room data-away={away ? '' : undefined} data-covered={form === 'menu' ? '' : undefined}>
	{#if title}<h1 class="raw">{title}</h1>{/if}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
	{#if back}<a class="back" href={back.href} data-back><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 4.500 7 12l7.500 7.500 1.900-1.900L10.800 12l5.600-5.600z" /></svg>{back.words}</a>{/if}
	{@render children()}
</div>

<style>
	.screen {
		/* The foot of the page: one line of the site stands there on a wide window. */
		--foot: 3.25rem;
		position: relative;
		height: calc(100svh - var(--above));
		padding: var(--place-top) clamp(0.75rem, 1.5vw, 1.5rem) var(--foot);
		color: var(--ink);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		min-height: 2.75rem;
		padding: 0 1.1rem 0 0.6rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	.back:hover {
		background: var(--chosen);
	}
	.back svg {
		width: 1.4rem;
	}
	/* Left what one chooses from, in the middle the thing, right what is said of it. */
	@media (min-width: 52.01rem) {
		.menu {
			display: grid;
			grid-template: minmax(0, 1fr) / minmax(0, min(32rem, 32%)) minmax(0, 1fr) minmax(0, min(32rem, 32%));
			gap: 0 1rem;
		}
		.wide {
			grid-template-columns: minmax(0, 21%) minmax(0, 1fr) minmax(0, 51%);
		}
		/* Nothing is chosen yet: the tray has the room. */
		.menu:not(:has(> :global([data-pane='thing']))) > :global([data-pane='list']) {
			grid-column: 1 / -1;
		}
		/* The list itself stands beside it. */
		.menu:not([data-away]):has(> :global([data-pane='list'])) > .back {
			display: none;
		}
		.menu > .back {
			position: absolute;
			z-index: 1;
			inset: calc(var(--place-top) + 0.25rem) auto auto calc(min(32rem, 32%) + 1.5rem);
		}
	}
	/* The thing above, and a sheet below it. */
	@media (max-width: 52rem) {
		.screen {
			--foot: 0rem;
			padding-inline: 0;
		}
		.menu {
			display: grid;
			grid-template: minmax(0, 1fr) / minmax(0, 1fr);
			padding-block-start: calc(var(--place-top) + 14svh);
		}
		.menu.chosen {
			grid-template: calc(45svh - var(--place-top)) minmax(0, 1fr) / minmax(0, 1fr);
			padding-block-start: var(--place-top);
		}
		.menu > .back {
			position: absolute;
			z-index: 1;
			inset: calc(var(--place-top) + 0.25rem) auto auto 0.75rem;
		}
		/* Somebody and what they like need more than a thing does. */
		.wide.chosen {
			grid-template-rows: calc(54svh - var(--place-top)) minmax(0, 1fr);
		}
		/* One of the two at a time: what lies open beside a list on a wide window was not chosen here. */
		.menu.chosen > :global([data-pane='list']),
		.menu:not(.chosen):has(> :global([data-pane='list'])) > :global(:is([data-pane='thing'], [data-pane='facts'])) {
			display: none;
		}
	}
	/* Very large letters, or a window as low as a hand: then the page moves after all, and nothing is cut off. */
	@media (max-height: 26rem) {
		.screen {
			height: auto;
			min-height: calc(100svh - var(--above));
		}
	}
	/* All is in the window at once, so the footer is one line in the corner, as on the front page. */
	:global {
		.shell:has(> main [data-screen]) > footer {
			width: auto;
			margin: 0;
			padding: 0 0.75rem;
		}
		@media (min-width: 52.01rem) {
			:root:has([data-screen]) {
				scrollbar-gutter: auto;
			}
			.shell:has(> main [data-screen]) > footer {
				position: fixed;
				z-index: 2;
				inset: auto auto 0.35rem 1rem;
				max-width: min(30rem, 100% - 1.5rem);
				border-radius: 1.4rem;
			}
			.shell:has(> main [data-screen]) > footer > details[open] > div {
				max-height: 60vh;
				overflow-y: auto;
			}
		}
	}
	@media print {
		.screen {
			display: block;
			height: auto;
			padding: 0;
		}
	}
</style>
