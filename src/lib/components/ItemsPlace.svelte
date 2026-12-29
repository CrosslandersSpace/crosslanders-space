<script lang="ts">
	import starter from '../../client/home.ts?worker&url';
	import type { Messages } from '../messages.ts';
	import { MAX_TEXT } from '../search-address.ts';

	/**
	 * The place of the items on the island, and that of the songs. The script lays their screen into it, `ItemScreen`: the list at the
	 * left, the card at the right when something is chosen, and the resident between them. Without it a search and a link.
	 */
	let { id, list, m, words, open }: { /** Of the place. */ id: string; list: string; m: Messages; /** What the search is for. */ words: string; /** The words of the link to the list. */ open: string } = $props();
</script>

<!-- It also brings the steps of a talk. -->
<svelte:head><script type="module" src={starter}></script></svelte:head>
<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<form class="find" role="search" aria-label={open} action="{list.split('?')[0]}#found" method="get">
	{#each new URLSearchParams(list.split('?')[1]) as [name, value] (name)}<input type="hidden" {name} {value} />{/each}
	<label class="raw" for="{id}-search">{words}</label>
	<input type="search" id="{id}-search" name="q" placeholder={words} maxlength={MAX_TEXT} autocomplete="off" />
	<button type="submit" aria-label={m.search.submit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z" /></svg></button>
</form>
<a class="door" href={list}>{open}</a>

<style>
	.find {
		display: flex;
		gap: 0.4rem;
		width: 100%;
		padding: 0.6rem;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	input {
		flex: 1;
		min-width: 0;
		min-height: 2.75rem;
		padding-inline: 1.1rem;
		border: 1px solid var(--control);
		border-radius: 1.5rem;
		font: inherit;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--ink);
		background: var(--chosen);
		cursor: pointer;
	}
	button svg {
		width: 1.4rem;
	}
	.door {
		display: grid;
		place-items: center;
		min-height: 2.75rem;
		padding: 0.4rem 1.1rem;
		border-radius: 1.5rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--on-dark);
		background: var(--go);
	}
	.door:hover {
		color: var(--ink);
		background: var(--chosen);
	}
	/* The screen of the items, in the place that is open. */
	:global {
		:is(#items, #songs):has(> [data-screen]) > .speech > :not(.hi),
		:is(#items, #songs):has(> [data-screen].chosen) > .speech {
			display: none;
		}
		:is(#items, #songs) > [data-screen] {
			height: 100%;
		}
		:is(#items, #songs) > [data-screen]::before {
			content: none;
		}
		@media (min-width: 52.01rem) {
			:is(#items, #songs) {
				--list: min(36rem, 38vw);
				--card: min(30rem, 35vw);
				--side: clamp(0.75rem, 1.5vw, 1.5rem);
			}
			:is(#items, #songs) > .speech {
				inset: auto var(--side) 1.25rem auto;
				translate: none;
				width: min(22rem, 35vw);
			}
			/* The resident is free between the tiles and the card. */
			:is(#items, #songs) > [data-screen] {
				grid-template-columns: var(--list) minmax(0, 1fr) var(--card);
				gap: 0;
			}
			:is(#items, #songs) > [data-screen] > [data-pane='list'] {
				grid-column: 1;
			}
			:is(#items, #songs) > [data-screen] > :is([data-pane='thing'], [data-pane='facts']) {
				grid-column: 3;
			}
			/* One button leads back at a time: first the card closes, then the place. */
			:is(#items, #songs):has(> .chosen) > .back {
				display: none;
			}
			:is(#items, #songs) > [data-screen] > .back {
				display: inline-flex;
				inset: calc(var(--place-top) + 0.25rem) auto auto calc(var(--list) + var(--side) + 0.75rem);
			}
		}
		/* Her face is free above the tiles and above the card. */
		@media (max-width: 52rem) {
			:is(#items, #songs):has(> [data-screen]) > .speech {
				display: none;
			}
			:is(#items, #songs) > [data-screen] {
				padding-block-start: calc(36.5svh - var(--above));
			}
			:is(#items, #songs) > [data-screen].chosen {
				grid-template-rows: 0 minmax(0, 38fr) minmax(0, 62fr);
				padding-block-start: calc(27.5svh - var(--above));
			}
			/* A larger head. */
			#songs > [data-screen].chosen {
				padding-block-start: calc(29svh - var(--above));
			}
			:is(#items, #songs) > [data-screen].chosen[data-dyeing] {
				grid-template-rows: 0 minmax(0, 1fr) auto;
			}
		}
	}
</style>
