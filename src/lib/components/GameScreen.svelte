<script lang="ts">
	import type { Snippet } from 'svelte';
	import card from '../../client/card.ts?worker&url';
	import { collectDoubts } from '../doubts.ts';

	/**
	 * One screen of the game: it fills the window, the place stands behind it, and only what lies in it moves.
	 * `form`: a menu (the list, and beside it one card: the thing, and what is said of it) or a talk. `title`: a heading for screen readers, if the content has none that all see.
	 * `back`: one step back. `chosen`: of a menu, the reader has asked for the thing of the card.
	 * `wide`: what is said of the thing is a table, and stands beside it with half of a wide window. Without a thing the list begins at the top on a narrow one too.
	 * `even`: there is no picture of the thing: what is said of it is one card, as wide as the list.
	 * `beside`: of a menu, what stands beside the list: a card, one that the script brings, one that is all words and has no thing above it, or nothing.
	 * `away`: the step back leaves this menu, so it is in sight on a wide window too.
	 */
	let {
		form,
		title,
		titleIn,
		back = null,
		chosen = false,
		beside = chosen ? 'card' : null,
		away = false,
		wide = false,
		even = false,
		children
	}: { form: 'menu' | 'talk'; title?: string; /** Its language, if it is a word of the game. */ titleIn?: string | undefined; back?: { href: string; words: string } | null; chosen?: boolean; beside?: 'card' | 'later' | 'whole' | null; away?: boolean; wide?: boolean; even?: boolean; children: Snippet } = $props();
	collectDoubts();
</script>

<!-- What is mentioned in a screen opens as a small card over it. -->
<svelte:head><script type="module" src={card}></script></svelte:head>
<div class={['screen', form, { chosen, wide, even }]} data-screen={form} data-room data-beside={beside} data-away={away ? '' : undefined} data-covered={form === 'menu' ? '' : undefined}>
	{#if title}<h1 class="raw" lang={titleIn}>{title}</h1>{/if}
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
	/* The place behind it is still there, and leaves the eye to what is read. */
	.menu::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0;
		background: color-mix(in srgb, var(--ink) 40%, transparent);
		backdrop-filter: blur(6px);
	}
	/* A blur over the living scene is made anew with each of its frames. */
	:global([data-waystation]) .menu::before {
		backdrop-filter: none;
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
	/* Somebody stands in the place itself, on no card. */
	.wide > :global([data-pane='thing']) {
		border-radius: 0;
		background: none;
		box-shadow: none;
	}
	/* Left what one chooses from, right one card: the thing, and below it what is said of it. */
	@media (min-width: 52.01rem) {
		.menu {
			display: grid;
			grid-template: minmax(0, 41%) minmax(0, 1fr) / minmax(0, 1fr) minmax(0, max(24rem, 37%));
			gap: 0 1rem;
		}
		/* On a low window what is said of the thing needs the room more. */
		@media (max-height: 44rem) {
			.menu:not(:global([data-dyeing])) {
				grid-template-rows: minmax(0, 35%) minmax(0, 1fr);
			}
		}
		.menu.wide:not(:global([data-dyeing])) {
			grid-template: minmax(0, 1fr) / minmax(0, 21%) minmax(0, 1fr) minmax(0, 51%);
		}
		.wide > :global(:is([data-pane='list'], [data-pane='thing'], [data-pane='facts'])) {
			grid-row: 1;
		}
		.wide > :global([data-pane='facts']) {
			grid-column: 3;
			border-radius: 1.6rem;
		}
		.menu.even {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.menu.even > :global([data-pane='facts']) {
			grid-row: 1 / span 2;
			border-radius: 1.6rem;
		}
		/* Nothing is beside it: the tray has the room. The frame says so, because a page comes in parts and the list can be there before the rest. */
		.menu:not([data-beside]) > :global([data-pane='list']) {
			grid-column: 1 / -1;
		}
		.menu[data-beside='whole'] > :global([data-pane='facts']) {
			grid-row: 1 / -1;
			border-radius: 1.6rem;
		}
		/* Nobody will bring what the room is kept for. */
		@media (scripting: none) {
			.menu[data-beside='later'] > :global([data-pane='list']) {
				grid-column: 1 / -1;
			}
		}
		/* While dyes are tried the whole card is the thing, its colours, and the price at its foot. */
		.menu:global([data-dyeing]) {
			grid-template-rows: minmax(0, 1fr) auto;
		}
		/* The list itself stands beside it. */
		.menu:not([data-away]):has(> :global([data-pane='list'])) > .back {
			display: none;
		}
		/* Above the list, which has its own head. */
		.menu[data-away] > :global([data-pane='list']) {
			margin-block-start: 3.25rem;
		}
		.menu[data-away] > .back {
			inset-block-start: var(--place-top);
		}
		.menu > .back {
			position: absolute;
			z-index: 1;
			inset: calc(var(--place-top) + 0.5rem) auto auto clamp(1.25rem, 2vw, 2rem);
		}
	}
	/* The list, or the card of what was chosen. */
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
			/* The step back, the thing, and what is said of it. The list waits behind that step. */
			grid-template: 3.25rem minmax(0, 38fr) minmax(0, 62fr) / minmax(0, 1fr);
			padding-block-start: var(--place-top);
		}
		.menu.chosen:global([data-dyeing]) {
			grid-template-rows: 3.25rem minmax(0, 1fr) auto;
		}
		.menu > .back {
			position: absolute;
			/* Above a thing that reaches up to it. */
			z-index: 2;
			inset: var(--place-top) auto auto 0.75rem;
		}
		.menu.even.chosen {
			grid-template-rows: 3.25rem minmax(0, 1fr);
		}
		.even.chosen > :global([data-pane='facts']) {
			grid-row: 2;
			border-radius: 1.6rem 1.6rem 0 0;
		}
		.menu.chosen[data-beside='whole'] > :global([data-pane='facts']) {
			grid-row: 2 / -1;
			border-radius: 1.6rem 1.6rem 0 0;
		}
		/* Somebody and what they like need more than a thing does. */
		.menu.wide.chosen {
			grid-template-rows: 3.25rem calc(54svh - var(--place-top) - 3.25rem) minmax(0, 1fr);
		}
		.wide.chosen > :global([data-pane='thing']) {
			grid-row: 1 / 3;
		}
		/* There is nobody to be seen above a list of everybody. */
		.menu.wide:not(.chosen) {
			padding-block-start: var(--place-top);
		}
		.menu.chosen > :global([data-pane='list']) {
			display: none;
		}
		/* What lies open beside a list on a wide window was not chosen here. */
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
	/* The class of the shell and the mark of the page are there before the first part of it. `:has` holds only when all of it is read in, and then everything moved. */
	/* All is in the window at once, so the footer is one line in the corner, as on the front page. */
	:global {
		.shell:is(.room, :has(> main [data-screen])) > footer {
			width: auto;
			margin: 0;
			padding: 0 0.75rem;
		}
		@media (min-width: 52.01rem) {
			:root:is([data-fills], :has([data-screen])) {
				scrollbar-gutter: auto;
			}
			.shell:is(.room, :has(> main [data-screen])) > footer {
				position: fixed;
				z-index: 2;
				inset: auto auto 0.35rem 1rem;
				max-width: min(30rem, 100% - 1.5rem);
				border-radius: 1.4rem;
			}
			.shell:is(.room, :has(> main [data-screen])) > footer > details[open] > div {
				max-height: 60vh;
				overflow-y: auto;
			}
		}
	}
	/* The small card, whatever opened it. */
	:global([data-small-card]) {
		width: min(26rem, 100% - 1.5rem);
		max-height: min(30rem, 80svh);
		margin: 0;
		padding: 0.75rem;
		border: 0;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.4rem 1.2rem var(--shadow), 0 0 0 2px var(--ink);
	}
	@media (max-width: 52rem) {
		:global([data-small-card]) {
			inset: auto 0.75rem 0.75rem;
			margin: 0 auto;
		}
	}
	/* What stood in the page as a part of its own is the card itself here. */
	:global([data-small-card][data-small-card] > [data-card]) {
		margin: 0;
		padding: 0;
		background: none;
	}
	@media print {
		.screen {
			display: block;
			height: auto;
			padding: 0;
		}
	}
</style>
