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
		{ step: 'down', text: t.down, sign: '↓' }
	]);
	/** Always in sight. The last one comes once the view is another than at the beginning. */
	const zooms = $derived([
		{ step: 'nearer', text: t.nearer, path: 'M12 6v12M6 12h12' },
		{ step: 'farther', text: t.farther, path: 'M6 12h12' },
		{ step: 'reset', text: t.reset, path: 'M5 12a7 7 0 1 0 2.300-5.200M5 4.500V9h4.500' }
	]);
</script>

<!-- All that moves the view, for who cannot drag it. -->
{#snippet moves()}
	<div class="steps" role="group" aria-label={t.controls}>
		{#each steps as { step, text, sign } (step)}<button type="button" data-step={step} aria-label={text} title={text}>{sign}</button>{/each}
		<button type="button" class="about" popovertarget="model-about" aria-label={t.aboutView} title={t.aboutView}>?</button>
	</div>
{/snippet}
<!-- Who wears it. -->
{#snippet person()}
	<fieldset data-part="person" hidden>
		<legend>{t.person}</legend>
		<div data-part="figure"></div>
	</fieldset>
{/snippet}
<div data-part="stage" hidden class={{ quiet }}>
	{#if !quiet}{@render views?.()}{/if}
	<div class="window">
	<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas tabindex="0" role="application" aria-describedby="model-how"></canvas>
	{#if !quiet}{@render moves()}{/if}
	<div class="zooms" role="group" aria-label={`${t.nearer} / ${t.farther}`}>
		{#each zooms as { step, text, path } (step)}<button type="button" data-step={step} aria-label={text} title={text}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg></button>{/each}
	</div>
	<div id="model-about" popover>
		<p id="model-how">{t.how}</p>
		{@render notes?.()}
		<p class="note" data-part="person-note" hidden>{t.personNote}</p>
	</div>
	</div>
	{#if quiet}
		<div class="measure">{@render size?.()}</div>
		<div class="bar">
			{@render views?.()}{@render extra?.()}
			<details class="rest"><summary aria-label={t.controls} title={t.controls}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z" /></svg></summary><div class="more">{@render person()}{@render children()}{@render moves()}</div></details>
		</div>
	{/if}
	{#if !quiet}{@render size?.()}{/if}
	{#if !quiet}{@render children()}{@render person()}{/if}
	<button type="button" data-part="close">{t.close}</button>
</div>

<style>
	/* It would be as wide as the longest name in a choice, also where the page is narrower. */
	fieldset {
		min-width: 0;
	}
	canvas:global([data-dark]) {
		background: var(--night-sky);
	}
	.window {
		position: relative;
	}
	/* The frame is the window's own. The canvas is put in anew when the browser has taken its graphics away, and the round corners of a new one are not always painted alike. */
	div:not(.quiet) > .window {
		overflow: hidden;
		height: min(26rem, 70vh);
		border: 1px solid var(--line);
		border-radius: 0.5rem;
	}
	div:not(.quiet) > .window > canvas {
		height: 100%;
		border: 0;
		border-radius: 0;
	}
	/* Inside it, where nothing cuts it off. */
	div:not(.quiet) > .window > canvas:focus-visible {
		outline-offset: -3px;
	}
	/* At the two sides of the picture, so that the thing in the middle stays free. The spaces between them belong to the picture. */
	.window .steps {
		position: absolute;
		inset: 0.5rem;
		display: grid;
		grid-template: 'about . .' auto '. . .' 1fr 'up . .' auto 'down . .' auto 'left right .' auto / auto auto 1fr;
		gap: 0.3rem;
		margin: 0;
		pointer-events: none;
	}
	.window button,
	.more button {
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
	.more button:hover {
		background: var(--chosen);
	}
	.zooms {
		position: absolute;
		inset: 0.3rem 0.3rem auto auto;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.window .zooms button {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		background: var(--card, var(--paper));
		box-shadow: none;
	}
	.zooms svg {
		width: 1.4rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	:global([data-viewer]:not([data-moved])) .zooms [data-step='reset'] {
		visibility: hidden;
	}
	/* The picture, and below it one row. */
	.quiet .window {
		flex: 1 1 0;
		min-height: 6rem;
		border-radius: 1.2rem;
	}
	/* Inside the picture, where nothing cuts it off. */
	.quiet .window:has(:global(canvas:focus-visible)) {
		outline: 3px solid var(--link);
		outline-offset: -3px;
	}
	.quiet canvas:focus-visible {
		outline: 0;
	}
	/* Where a figure goes on outside the picture, it fades out. */
	.quiet canvas:global([data-below]:not([data-dark])) {
		mask-image: linear-gradient(#000 calc(100% - 2rem), transparent);
	}
	.quiet canvas:global([data-above]:not([data-dark])) {
		mask-image: linear-gradient(transparent, #000 2rem);
	}
	/* How large it is. The line keeps its room, so that the buttons stay under a hand that presses twice. */
	.measure {
		display: none;
		flex: none;
		height: 1.5rem;
	}
	.quiet:has(:global([data-part='cells']:not([hidden]))) .measure {
		display: block;
	}
	.measure > :global([data-part='size']) {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.5rem;
		white-space: nowrap;
		text-align: center;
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
		padding-block-start: 0.25rem;
	}
	/* All of them have one form. */
	.bar :global(:is([data-part='views'] button, a):not([aria-pressed='true'], [aria-expanded='true'], :hover)) {
		background: var(--card, var(--paper));
	}
	.bar :global(:is([data-part='views'] button, a)) {
		border-color: transparent;
	}
	.bar > :global([data-part='views']) {
		margin: 0;
	}
	/* All in one row, if the words allow it. Else the picture gives the room. */
	@media (max-width: 52rem) {
		.bar {
			gap: 0.2rem;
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
		background: var(--card, var(--paper));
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
	/* One sheet over the lower edge of the picture, with all of them in one row. */
	.more {
		position: absolute;
		z-index: 2;
		inset: auto 0 100%;
		max-width: 24rem;
		margin-inline: auto;
		padding: 0.25rem;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0 0 2px var(--card, var(--line)), 0 0.3rem 0.8rem var(--shadow);
	}
	.more > :global(:not(.steps)) {
		margin: 0;
		padding: 0.3rem 0.5rem;
		border: 0;
	}
	.more > :global([hidden]) {
		display: none;
	}
	.more :global(select) {
		min-height: 2.5rem;
		padding-inline: 0.7rem;
		border: 0;
		border-radius: 1.2rem;
		font: inherit;
		color: var(--ink);
		background: var(--card, var(--paper));
	}
	.more .steps {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 0;
		margin: 0;
	}
	.more button {
		grid-area: auto;
		width: 100%;
		/* Five share the row, also with letters twice as large on the smallest phone. */
		min-width: 0;
		border-radius: 1.2rem;
		background: none;
		box-shadow: none;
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
