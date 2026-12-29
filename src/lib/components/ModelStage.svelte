<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PageContext } from '../page-context.ts';

	/** Where the viewer draws, with all that moves the view. `views`: other ways to see the things, before the picture; `size`: how large a thing is, in one line; `notes`: what is said about it all, behind the question mark. `children`: what is chosen about the things. */
	let { page, quiet = false, views, extra, size, notes, children }: { page: Pick<PageContext, 'm'>; /** Nothing stands over the picture: the buttons are below it, and what moves the view is behind one. */ quiet?: boolean; views?: Snippet; /** Beside the views. */ extra?: Snippet; size?: Snippet; notes?: Snippet; children: Snippet } = $props();
	const t = $derived(page.m.models);
	const steps = $derived([
		{ step: 'left', text: t.left, sign: '↺' },
		{ step: 'right', text: t.right, sign: '↻' },
		{ step: 'up', text: t.up, sign: '↑' },
		{ step: 'down', text: t.down, sign: '↓' },
		{ step: 'nearer', text: t.nearer, sign: '+' },
		{ step: 'farther', text: t.farther, sign: '−' },
		{ step: 'reset', text: t.reset, sign: '⌂' }
	]);
</script>

<!-- All that moves the view, for who cannot drag it. -->
{#snippet moves()}
	<div class="steps" role="group" aria-label={t.controls}>
		{#each steps as { step, text, sign } (step)}<button type="button" data-step={step} aria-label={text} title={text}>{sign}</button>{/each}
		<button type="button" class="about" popovertarget="model-about" aria-label={t.aboutView} title={t.aboutView}>?</button>
	</div>
{/snippet}
<div data-part="stage" hidden class={{ quiet }}>
	{#if !quiet}{@render views?.()}{/if}
	<div class="window">
	<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas tabindex="0" role="application" aria-describedby="model-how"></canvas>
	{#if quiet}{@render size?.()}{:else}{@render moves()}{/if}
	<div id="model-about" popover>
		<p id="model-how">{t.how}</p>
		{@render notes?.()}
		<p class="note" data-part="person-note" hidden>{t.personNote}</p>
	</div>
	</div>
	{#if quiet}
		<div class="bar">
			{@render views?.()}{@render extra?.()}
			<details class="rest"><summary aria-label={t.controls} title={t.controls}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z" /></svg></summary>{@render moves()}</details>
		</div>
	{/if}
	{#if !quiet}{@render size?.()}{/if}
	{@render children()}
	<fieldset data-part="person" hidden>
		<legend>{t.person}</legend>
		<div data-part="figure"></div>
	</fieldset>
	<button type="button" data-part="close">{t.close}</button>
</div>

<style>
	/* It would be as wide as the longest name in a choice, also where the page is narrower. */
	fieldset {
		min-width: 0;
	}
	canvas:global([data-dark]) {
		background: #1d2336;
	}
	.window {
		position: relative;
	}
	/* At the two sides of the picture, so that the thing in the middle stays free. The spaces between them belong to the picture. */
	.window .steps {
		position: absolute;
		inset: 0.5rem;
		display: grid;
		grid-template: 'about . home' auto '. . .' 1fr 'left . right' auto 'up . nearer' auto 'down . farther' auto / auto 1fr auto;
		gap: 0.3rem;
		margin: 0;
		pointer-events: none;
	}
	.window button,
	.rest button {
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
		pointer-events: auto;
		cursor: pointer;
	}
	.window button:hover,
	.rest button:hover {
		background: var(--chosen);
	}
	/* The picture, and below it one row. */
	.quiet .window {
		flex: 1 1 0;
		min-height: 6rem;
	}
	.bar {
		position: relative;
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: start;
		justify-content: center;
		gap: 0.3rem;
		min-height: 3.25rem;
		padding-inline: 0.5rem;
	}
	.bar > :global([data-part='views']) {
		margin: 0;
	}
	/* All in one row, if the words allow it. Else the picture gives the room. */
	@media (max-width: 52rem) {
		.bar {
			gap: 0.2rem;
			padding-inline: 0.25rem;
		}
		.bar :global(a) {
			padding-inline: 0.6rem;
			font-size: 0.8125rem;
		}
	}
	.rest summary {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		list-style: none;
		background: var(--paper);
		cursor: pointer;
	}
	.rest summary::-webkit-details-marker {
		display: none;
	}
	.rest[open] summary,
	.rest summary:hover {
		background: var(--chosen);
	}
	.rest svg {
		width: 1.5rem;
		fill: var(--ink);
	}
	.rest .steps {
		position: absolute;
		z-index: 2;
		inset: auto 0 100%;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.15rem;
		width: fit-content;
		margin-inline: auto;
	}
	.about {
		grid-area: about;
	}
	[data-step='left'] {
		grid-area: left;
	}
	[data-step='right'] {
		grid-area: right;
	}
	[data-step='up'] {
		grid-area: up;
	}
	[data-step='down'] {
		grid-area: down;
	}
	[data-step='nearer'] {
		grid-area: nearer;
	}
	[data-step='farther'] {
		grid-area: farther;
	}
	[data-step='reset'] {
		grid-area: home;
	}
	[popover] {
		width: min(24rem, 100% - 1.5rem);
		margin: auto;
		padding: 1rem 1.25rem;
		border: 0;
		border-radius: 1.6rem;
		text-align: start;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* The size in cells, in one line. */
	div > :global([data-part='size']) {
		margin-block: 0.4rem;
		font-weight: 700;
		text-align: center;
	}
	/* On the picture: a line of its own would move the buttons away from a hand that presses twice. In a corner, where no cells lie. */
	.quiet .window > :global([data-part='size']) {
		position: absolute;
		inset: 0.6rem auto auto 0.6rem;
		width: fit-content;
		max-width: 45%;
		margin: 0;
		padding: 0.15rem 0.9rem;
		text-align: start;
		border-radius: 1.2rem;
		background: var(--paper);
		pointer-events: none;
	}
	/* While it waits: three dots, and words only for who does not see them. */
	:global([data-viewer] [data-part='status'].waits)::before {
		content: '● ● ●';
		display: block;
		text-align: center;
		letter-spacing: 0.2em;
		color: var(--button);
	}
	@media (prefers-reduced-motion: no-preference) {
		:global([data-viewer] [data-part='status'].waits)::before {
			animation: waits 1.4s ease-in-out infinite alternate;
		}
	}
	@keyframes waits {
		from {
			opacity: 0.25;
		}
	}
	[popover]::backdrop {
		background: var(--veil);
	}
	[data-part='close'] {
		padding-inline: 1.1rem;
		border: 0;
		border-radius: 1.4rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
</style>
