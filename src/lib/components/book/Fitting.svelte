<script lang="ts">
	import viewer from '../../../viewer/view.ts?worker&url';
	import type { BookWords } from '../../book/words.ts';
	import type { Locale } from '../../contracts/locales.ts';
	import { viewerWords } from '../../messages-models.ts';
	import { messagesFor } from '../../messages.ts';

	/** The figure beside the list of clothes. The script fills in what it wears; where nothing can be drawn in 3D the pictures of it stand here. */
	let { locale, words }: { locale: Locale; words: BookWords } = $props();
	const text = $derived(messagesFor(locale));
	const f = $derived(text.messages.fashion);
	const t = $derived(text.messages.models);
	const steps = $derived([
		{ step: 'left', name: t.left, sign: 'left' },
		{ step: 'right', name: t.right, sign: 'right' },
		{ step: 'nearer', name: t.nearer, sign: 'nearer' },
		{ step: 'farther', name: t.farther, sign: 'farther' }
	]);
</script>

<div class="fit" data-part="fit">
	<div class="outfits" role="group" aria-label={words.outfits} data-part="outfits"></div>
	<div class="figure-place" data-part="fitting" data-models="/{locale}/models" data-viewer={viewer} data-picture={f.figure} {...viewerWords(t)} data-ready="" data-failed={f.noFigure}>
		<div class="flat" data-part="flat"></div>
		<div class="figure" data-part="stage" lang={text.language} hidden>
			<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas tabindex="0" role="application" aria-describedby="fitting-how"></canvas>
			<div class="turns" role="group" aria-label={t.controls}>
				{#each steps as { step, name, sign } (step)}<button type="button" data-step={step} aria-label={name} title={name}><span class="sign" data-sign={sign}></span></button>{/each}
				<button type="button" class="back" data-step="reset" aria-label={t.reset} title={t.reset}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.300-5.200M5 4.500V9h4.500" /></svg></button>
			</div>
			<p class="raw" id="fitting-how">{t.how}</p>
		</div>
		<p class="state" data-part="status" role="status" lang={text.language}></p>
		<button type="button" class="ask" data-part="open" lang={text.language} hidden>{f.open}</button>
		<div class="tools">
			<button type="button" data-part="undo" disabled aria-label={words.undo} title={words.undo}><span class="sign" data-sign="undo"></span></button>
			<button type="button" data-part="dye" aria-expanded="false" disabled aria-label={words.dyeing} title={words.dyeing}><span class="sign" data-sign="dye"></span></button>
			<button type="button" data-choices="pose" aria-expanded="false" hidden aria-label={words.pose} title={words.pose}><span class="sign" data-sign="pose"></span></button>
			<button type="button" data-choices="skin" aria-expanded="false" hidden aria-label={words.skin} title={words.skin}><span class="sign" data-sign="skin"></span></button>
			<button type="button" data-part="dark" data-lamp="glow" aria-pressed="false" hidden aria-label={words.dark} title={words.dark}><span class="sign" data-sign="night"></span></button>
		</div>
		<div class="figure-choices" data-part="choices" hidden></div>
		<!-- The view makes its own choices here. They are shown as buttons above. -->
		<div data-part="person" hidden><div data-part="figure" hidden></div></div>
	</div>
	<div class="dressed">
		<ul class="worn" data-part="worn"></ul>
		<div class="chosen-one" data-part="one" hidden></div>
	</div>
	<div class="foot" data-part="foot"></div>
</div>

<style>
	.fit {
		display: grid;
		flex: 1;
		/* The figure has all of the height but two lines. */
		grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) auto;
		gap: 0.5rem;
		min-height: 0;
	}
	.fit > .outfits,
	.foot {
		grid-column: 1 / -1;
	}
	.dressed {
		position: relative;
		grid-row: 2;
		grid-column: 2;
		min-height: 0;
	}
	.figure-place {
		position: relative;
		grid-row: 2;
		overflow: hidden;
		border-radius: 1.2rem;
		color: var(--ink);
		background: var(--paper);
	}
	.figure,
	canvas,
	.flat {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	canvas {
		display: block;
		cursor: grab;
		touch-action: pan-y;
	}
	canvas:focus-visible {
		outline: 3px solid var(--link);
		outline-offset: -3px;
	}
	.flat {
		display: flex;
		flex-wrap: wrap;
		place-content: center;
		gap: 0.4rem;
		padding: 1rem 1rem 1rem 3.5rem;
		overflow: hidden;
	}
	.flat:has(+ .figure:not([hidden])) {
		display: none;
	}
	.flat :global(img) {
		width: 5.5rem;
		height: 5.5rem;
	}
	.state {
		position: absolute;
		inset: auto 0.6rem 4rem 3.5rem;
		margin: 0;
		text-align: center;
		pointer-events: none;
	}
	.ask {
		position: absolute;
		inset: auto 0.8rem 0.8rem 3.5rem;
		min-height: 2.75rem;
		border: 0;
		border-radius: 1rem;
		font: inherit;
		color: var(--on-dark);
		background: var(--go);
		cursor: pointer;
	}
	canvas:global([data-free]) {
		touch-action: none;
	}
	canvas:global([data-dark]) {
		border-radius: 1.2rem;
		background: var(--night-sky);
	}
	canvas:global([data-dark]) ~ .turns button {
		background: var(--paper);
	}
	canvas:global([data-held]) {
		cursor: grabbing;
	}
	.back {
		order: -1;
	}
	.back svg {
		width: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	:global([data-viewer]:not([data-moved])) .back {
		visibility: hidden;
	}
	.turns {
		position: absolute;
		bottom: 0.5rem;
		left: 0.5rem;
		display: grid;
		gap: 0.3rem;
	}
	.turns button {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--ink);
		background: var(--veil);
		cursor: pointer;
	}
	.tools {
		position: absolute;
		top: 0.5rem;
		left: 0.5rem;
		display: grid;
		gap: 0.3rem;
	}
	.tools button {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--on-dark);
		background: var(--ink);
		cursor: pointer;
	}
	.tools button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.tools button:global([aria-expanded='true']),
	.tools button:global([aria-pressed='true']) {
		background: var(--go);
	}
	.figure-choices {
		position: absolute;
		top: 0.3rem;
		right: 0.3rem;
		display: flex;
		justify-content: end;
		flex-wrap: wrap;
		align-content: start;
		gap: 0.35rem;
		/* At the side, so that the figure is seen. */
		width: 6.2rem;
		max-height: calc(100% - 3.6rem);
		overflow: auto;
		padding: 0.3rem;
		scrollbar-width: none;
	}
	[hidden] {
		display: none !important;
	}
</style>
