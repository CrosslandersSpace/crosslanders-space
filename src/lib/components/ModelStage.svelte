<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PageContext } from '../page-context.ts';

	/** Where the viewer draws, with all that moves the view. `views`: other ways to see the things, before the picture; `size`: how large a thing is, in one line; `notes`: what is said about it all, behind the question mark. `children`: what is chosen about the things. */
	let { page, views, size, notes, children }: { page: Pick<PageContext, 'm'>; views?: Snippet; size?: Snippet; notes?: Snippet; children: Snippet } = $props();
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

<div data-part="stage" hidden>
	{@render views?.()}
	<div class="window">
	<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas tabindex="0" role="application" aria-describedby="model-how"></canvas>
	<div class="steps" role="group" aria-label={t.controls}>
		{#each steps as { step, text, sign } (step)}<button type="button" data-step={step} aria-label={text} title={text}>{sign}</button>{/each}
		<button type="button" class="about" popovertarget="model-about" aria-label={t.aboutView} title={t.aboutView}>?</button>
	</div>
	<div id="model-about" popover>
		<p id="model-how">{t.how}</p>
		{@render notes?.()}
		<p class="note" data-part="person-note" hidden>{t.personNote}</p>
	</div>
	</div>
	{@render size?.()}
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
	.window button {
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
	.window button:hover {
		background: var(--chosen);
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
