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
		{ step: 'left', name: t.left, sign: '↺' },
		{ step: 'right', name: t.right, sign: '↻' },
		{ step: 'nearer', name: t.nearer, sign: '+' },
		{ step: 'farther', name: t.farther, sign: '−' }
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
				{#each steps as { step, name, sign } (step)}<button type="button" data-step={step} aria-label={name} title={name}>{sign}</button>{/each}
			</div>
			<p class="raw" id="fitting-how">{t.how}</p>
		</div>
		<p class="state" data-part="status" role="status" lang={text.language}></p>
		<button type="button" class="ask" data-part="open" lang={text.language} hidden>{f.open}</button>
		<div class="tools">
			<button type="button" data-part="undo" disabled>{words.undo}</button>
			<button type="button" data-part="dye" aria-expanded="false" disabled>{words.dyeing}</button>
			<button type="button" data-choices="pose" aria-expanded="false" hidden>{words.pose}</button>
			<button type="button" data-choices="skin" aria-expanded="false" hidden>{words.skin}</button>
			<button type="button" data-part="dark" data-lamp="glow" aria-pressed="false" hidden>{words.dark}</button>
		</div>
		<div class="figure-choices" data-part="choices" hidden></div>
		<!-- The view makes its own choices here. They are shown as buttons above. -->
		<div data-part="person" hidden><div data-part="figure" hidden></div></div>
	</div>
	<ul class="worn" data-part="worn"></ul>
	<div class="chosen-one" data-part="one" hidden></div>
	<div class="foot" data-part="foot"></div>
</div>

<style>
	.fit {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.6rem;
		min-height: 0;
		overflow: hidden auto;
		scrollbar-width: thin;
	}
	.figure-place {
		position: relative;
		flex: 1 0 20rem;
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
		padding: 1rem 6rem 1rem 1rem;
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
		inset: auto 7rem 4rem 0.6rem;
		margin: 0;
		text-align: center;
		pointer-events: none;
	}
	.ask {
		position: absolute;
		inset: auto 7rem 0.8rem 0.8rem;
		min-height: 2.75rem;
		border: 0;
		border-radius: 1rem;
		font: inherit;
		color: var(--on-dark);
		background: var(--go);
		cursor: pointer;
	}
	.turns {
		position: absolute;
		bottom: 0.5rem;
		left: 0.5rem;
		display: flex;
		gap: 0.2rem;
	}
	.turns button {
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		font: 700 1.2rem/1 sans-serif;
		color: var(--ink);
		background: var(--veil);
		cursor: pointer;
	}
	.tools {
		position: absolute;
		right: 0.5rem;
		bottom: 0.5rem;
		display: grid;
		gap: 0.35rem;
	}
	.tools button {
		min-height: 2.5rem;
		padding: 0 0.9rem;
		border: 0;
		border-radius: 1.25rem;
		font: inherit;
		font-size: 0.9rem;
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
		left: 0.3rem;
		display: flex;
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
