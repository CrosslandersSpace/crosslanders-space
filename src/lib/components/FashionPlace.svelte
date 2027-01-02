<script lang="ts">
	import viewer from '../../viewer/view.ts?worker&url';
	import { MAX_NAME } from '../boards/model.ts';
	import { viewById } from '../contracts/views.ts';
	import { viewerWords } from '../messages-models.ts';
	import type { PageContext } from '../page-context.ts';
	import { BOARDS } from '../waystation/places.ts';

	/**
	 * The place for outfits: a figure over the whole screen, and what can be put on it. The script of the records fills it
	 * in. Until the figure is there, and where nothing can be drawn in 3D, the pictures of what is worn stand in its place.
	 */
	let { sample, page }: { sample: boolean; page: PageContext } = $props();
	const f = $derived(page.m.fashion);
	const t = $derived(page.m.models);
	const pathOf = (view: 'I01V' | 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}`;
	const steps = $derived([
		{ step: 'left', text: t.left, sign: '↺' },
		{ step: 'right', text: t.right, sign: '↻' },
		{ step: 'nearer', text: t.nearer, sign: '+' },
		{ step: 'farther', text: t.farther, sign: '−' },
		{ step: 'reset', text: t.reset, sign: '⌂' }
	]);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the paths of views -->
<section
	class="fashion"
	aria-labelledby="fashion-title"
	data-room
	data-boards="fashion"
	data-fashion="/{page.locale}/models"
	data-item="{pathOf('I02V')}/"
	data-recipe="{pathOf('G07')}/"
	data-ways={JSON.stringify(page.m.method)}
	data-viewer={viewer}
	data-picture={f.figure}
	{...viewerWords(t)}
	data-ready=""
	data-failed={f.noFigure}
>
	<div class="view">
		<h1 id="fashion-title">{f.title}</h1>
		<div data-part="flat"></div>
		<div data-part="stage" hidden>
			<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
			<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
			<canvas tabindex="0" role="application" aria-describedby="fashion-how"></canvas>
			<button type="button" class="mirror" data-part="mirror" aria-label={f.mirror} title={f.mirror}><canvas></canvas></button>
			<div class="steps" role="group" aria-label={t.controls}>
				{#each steps as { step, text, sign } (step)}<button type="button" data-step={step} aria-label={text} title={text}>{sign}</button>{/each}
			</div>
			<p class="raw" id="fashion-how">{t.how}</p>
		</div>
		<noscript><p class="off">{f.off} <a href={pathOf('I01V')}>{f.search}</a></p></noscript>
		<div class="before">
			<p data-part="status" role="status"></p>
			<button type="button" data-part="open" hidden>{f.open}</button>
		</div>
	</div>
	<div class="tools" data-part="tools" hidden>
		<button type="button" data-part="dark" data-lamp="glow" aria-pressed="false" hidden><span aria-hidden="true">☾</span> <span class="word">{f.dark}</span></button>
		<button type="button" data-part="undo" title={f.undo} disabled><span aria-hidden="true">↶</span> <span class="word">{f.undo}</span></button>
		<button type="button" data-part="save-open">{f.save}</button>
		<button type="button" data-part="share">{f.share}</button>
	</div>
	<div class="tray" data-part="tray" hidden>
		<div class="chosen" data-part="chosen" hidden></div>
		<div class="parts" role="group" aria-label={f.parts} data-part="parts"></div>
		<div class="choices" data-part="choices">
		<label class="find"><span class="raw">{f.find}</span><input type="search" data-part="find" placeholder={f.find} maxlength={MAX_NAME} autocomplete="off" /></label>
		<ul class="things" data-part="things"></ul>
		<div data-part="posing" hidden><div data-part="person" hidden><div data-part="figure"></div></div></div>
		<details>
			<summary>{f.about}</summary>
			<p class="note">{f.aboutParts}</p>
			<p class="note" data-part="about-glow">{f.aboutGlow}</p>
			<p class="note">{t.dyeNote} {t.accent}</p>
			<p class="note">{t.personNote}</p>
			<p class="note">{sample ? t.invented : t.note}</p>
		</details>
		</div>
	</div>
	<dialog data-part="saving" aria-labelledby="fashion-saving">
		<h2 id="fashion-saving">{f.save}</h2>
		<p data-part="no-store" hidden>{f.noStore}</p>
		<div data-part="store" hidden>
			<button type="button" data-part="save-again" hidden>{f.save}</button>
			<form data-part="save-new" aria-label={f.saveNew} autocomplete="off">
				<label for="fashion-name">{f.name}</label>
				<input id="fashion-name" data-part="name" maxlength={MAX_NAME} />
				<button type="submit">{f.saveNew}</button>
			</form>
			<p data-part="saved" role="status"></p>
			<h3>{f.mine}</h3>
			<ul data-part="mine"></ul>
			<p class="note">{f.device}</p>
			<p class="links"><a href="/{page.locale}/{BOARDS}">{f.boards}</a></p>
		</div>
		<form method="dialog" aria-label="{f.close}: {f.save}"><button>{f.close}</button></form>
	</dialog>
	<dialog data-part="sharing" aria-labelledby="fashion-sharing">
		<h2 id="fashion-sharing">{f.share}</h2>
		<label for="fashion-address">{f.address}</label>
		<input id="fashion-address" readonly data-part="address" />
		<p data-part="copied" role="status"></p>
		<p class="note">{f.shareNote}</p>
		<form method="dialog" aria-label="{f.close}: {f.share}"><button>{f.close}</button></form>
	</dialog>
</section>

<style>
	/* It fills the window. The header lies over its first `--place-top`, and the still of the Waystation behind all of it. */
	.fashion {
		position: relative;
		display: grid;
		grid-template: minmax(0, 1fr) minmax(0, 46%) / minmax(0, 1fr);
		--least: 38rem;
		height: max(calc(100svh - var(--above, 0px)), var(--least));
		padding-block-start: var(--place-top, 0rem);
		color: var(--ink);
	}
	.view {
		/* How wide they are. */
		--steps: 2.75rem;
		position: relative;
		grid-area: 1 / 1;
	}
	h1 {
		position: absolute;
		z-index: 1;
		margin: 0.5rem 0.75rem;
		padding: 0.4rem 0.9rem;
		font-size: 1.15rem;
		background: var(--veil);
		border-radius: 1.4rem;
		pointer-events: none;
	}
	/* The head stays below the title and the buttons. */
	[data-part='stage'] {
		position: absolute;
		inset: 3.25rem 0 0;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* It hangs below the title. Without its size nothing could be drawn in it, so it is only not seen until then. */
	.view .mirror {
		position: absolute;
		inset: 0.25rem auto auto 0.75rem;
		height: min(50%, 21rem);
		aspect-ratio: 4 / 7;
		padding: 0;
		overflow: hidden;
		border: 0.3rem solid var(--paper);
		border-radius: 10rem 10rem 1rem 1rem;
		background: var(--veil);
	}
	.mirror:not(:has([data-drawn])) {
		visibility: hidden;
	}
	[role='application'] {
		display: block;
		cursor: grab;
		touch-action: pan-y;
	}
	canvas:focus-visible {
		outline: 3px solid var(--link);
		outline-offset: -3px;
	}
	.steps {
		position: absolute;
		inset: auto 0.5rem 0.5rem auto;
		display: grid;
		gap: 0.25rem;
	}
	.fashion :global(button) {
		font: inherit;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--control);
		border-radius: 1.4rem;
		cursor: pointer;
	}
	.fashion :global(button:disabled) {
		color: var(--ink-quiet);
		cursor: default;
	}
	/* What lies in the place has the edge of things in the game. */
	.view button,
	.tools button {
		border: 0;
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	/* What is worn, as pictures, until the figure is there. */
	[data-part='flat'] {
		position: absolute;
		inset: 3rem 1rem 4.5rem;
		display: flex;
		flex-wrap: wrap;
		place-content: center;
		gap: 0.5rem;
		overflow: hidden;
	}
	[data-part='flat'] :global(img) {
		width: min(11rem, 40%);
		height: auto;
		object-fit: contain;
	}
	[data-part='flat']:has(+ [data-part='stage']:not([hidden])) {
		display: none;
	}
	/* Beside the steps. */
	.before,
	.off {
		position: absolute;
		inset: auto calc(0.75rem + var(--steps)) 1rem 0.75rem;
		margin: 0;
	}
	.before {
		display: grid;
		justify-items: start;
		gap: 0.5rem;
		pointer-events: none;
	}
	[data-part='stage'][hidden] ~ .before {
		inset-inline-end: 0.75rem;
	}
	/* The line of the site stands in that corner. */
	@media (min-width: 52.01rem) {
		.before,
		.off {
			/* Where the window is lower than the place, that line stands higher. */
			inset-block-end: calc(3.5rem + max(0px, var(--least) - 100svh + var(--above, 0px)));
		}
		/* The mirror hangs just above it there. */
		@media (max-height: 36rem) {
			.before,
			.off {
				inset-inline-start: 6.5rem;
			}
		}
	}
	.before > * {
		margin: 0;
		pointer-events: auto;
	}
	[data-part='status']:not(:empty),
	.off {
		padding: 0.4rem 0.9rem;
		background: var(--veil);
		border-radius: 1rem;
	}
	[data-part='open'] {
		padding-inline: 1rem;
		color: var(--on-dark);
		background: var(--go);
	}
	.tools {
		position: absolute;
		z-index: 1;
		inset: calc(var(--place-top, 0rem) + 0.5rem) 0.5rem auto auto;
		display: flex;
		gap: 0.25rem;
	}
	.tools button {
		padding-inline: 0.75rem;
	}
	.tray {
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
		background: var(--paper);
		border-radius: 1.5rem 1.5rem 0 0;
		box-shadow: 0 -0.3rem 0 var(--shadow);
	}
	/* Only this moves, so that what was pressed stays under the finger. */
	.choices {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0 0.75rem 1rem;
	}
	.parts {
		flex: none;
		display: flex;
		gap: 0.35rem;
		padding: 0.4rem 0.75rem;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.parts :global(button) {
		flex: none;
		padding-inline: 0.9rem;
		border-radius: 1.4rem;
	}
	.fashion :global([aria-pressed='true']) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 3px var(--ink);
	}
	.find input,
	dialog input {
		font: inherit;
		width: 100%;
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--control);
		border-radius: 0.6rem;
	}
	.choices :global(label:has(select)) {
		display: grid;
		margin-block: 0.75rem;
	}
	.choices :global(select) {
		font: inherit;
		min-height: 2.75rem;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--control);
		border-radius: 0.6rem;
	}
	.things {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.25rem, 1fr));
		gap: 0.5rem;
		margin: 0.5rem 0;
		padding: 0;
		list-style-type: '';
	}
	.things :global(li) {
		margin: 0;
		content-visibility: auto;
		contain-intrinsic-size: auto 8rem;
	}
	/* Words in place of things. */
	.things :global(li:not(:has(> button))) {
		grid-column: 1 / -1;
		contain-intrinsic-size: auto 2rem;
	}
	.things :global(li > button) {
		display: grid;
		place-items: center;
		align-content: center;
		width: 100%;
		height: 100%;
		min-height: 6.25rem;
		border-radius: 1rem;
		padding: 0.35rem;
		font-size: 0.8125rem;
		line-height: 1.3;
		overflow-wrap: anywhere;
		hyphens: auto;
		hyphenate-limit-chars: 10 4 3;
	}
	.things :global(img) {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
		object-fit: contain;
	}
	.chosen {
		flex: none;
		max-height: 60%;
		overflow-y: auto;
		padding: 0.4rem 0.75rem;
		border-block-end: 1px solid var(--line);
	}
	.chosen :global(:is(h2, p)) {
		margin: 0;
	}
	.chosen :global(h2) {
		font-size: 1rem;
	}
	.chosen :global(.row) {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.chosen :global(.row > div) {
		flex: 1;
		min-width: 0;
	}
	.chosen :global(.row > button) {
		flex: none;
		padding-inline: 0.75rem;
	}
	/* One line that moves sideways: there can be more than a hundred. */
	.chosen :global(.colors) {
		display: flex;
		gap: 0.35rem;
		padding: 0.25rem 0;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.chosen :global(.colors button) {
		flex: none;
		width: 2.75rem;
		padding: 0;
		overflow: hidden;
		font-size: 0.75rem;
	}
	.chosen :global(.colors button.plain) {
		width: auto;
		padding-inline: 0.75rem;
	}
	.chosen :global(.colors img) {
		display: block;
		width: 100%;
		height: 2.65rem;
	}
	/* What glows has a small star. */
	.fashion :global([data-glows]) {
		position: relative;
	}
	.fashion :global([data-glows]::after) {
		content: '✦';
		position: absolute;
		inset: auto 0.1rem 0.1rem auto;
		padding: 0 0.2rem;
		font-size: 0.8rem;
		line-height: 1.1;
		color: var(--ink);
		background: var(--paper);
		border-radius: 1rem;
	}
	.fashion :global(canvas[data-dark]),
	.fashion :global(canvas[data-dark] + .mirror) {
		background: var(--night-sky);
	}
	.tools button {
		white-space: nowrap;
	}
	/* Only its sign where there is little room. */
	@media (max-width: 72rem) {
		.tools .word {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	dialog {
		width: min(26rem, calc(100vw - 2rem));
		padding: 1rem 1.25rem;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--line);
		border-radius: 1rem;
	}
	dialog::backdrop {
		background: #0006;
	}
	dialog h2 {
		margin-block-start: 0;
	}
	dialog :global(button) {
		width: 100%;
		margin-block: 0.4rem;
		padding-inline: 1rem;
	}
	dialog ul {
		max-height: 30dvh;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style-type: '';
	}
	/* Beside the figure where the screen is wide, and on a phone that lies on its side. */
	@media (min-width: 56rem), (orientation: landscape) and (max-height: 36rem) {
		.fashion {
			grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(18rem, 25rem);
		}
		.tray {
			grid-area: 1 / 2;
			margin: 0.5rem 0.75rem 0.75rem 0;
			border-radius: 1.5rem;
			box-shadow: 0 0.3rem 0 var(--shadow);
		}
		.tools {
			inset: 0.5rem auto auto auto;
			position: relative;
			grid-area: 1 / 1;
			place-self: start end;
			margin-inline-end: 0.5rem;
		}
	}
	/* On a phone the moon says it, below the others; the word is still there for who does not see it. */
	@media (max-width: 30rem) {
		.tools button {
			padding-inline: 0.6rem;
		}
		.tools [data-part='dark'] {
			position: absolute;
			inset: calc(100% + 0.5rem) 0 auto auto;
		}
	}
	/* On the smallest phone the title, four buttons and the steps have to share very little. */
	@media (max-width: 24rem) {
		h1 {
			margin-inline-start: 0.5rem;
			padding-inline: 0.4rem;
			font-size: 1rem;
		}
		.tools button {
			padding-inline: 0.5rem;
			font-size: 0.9rem;
		}
		.view {
			--steps: 5.75rem;
		}
		.steps {
			grid-template-columns: auto auto;
		}
	}
	@media (min-width: 56rem) and (min-height: 36rem) {
		.parts {
			flex-wrap: wrap;
		}
		[data-part='stage'] {
			inset-block-start: 0;
		}
		.view .mirror {
			inset-block-start: 4rem;
		}
	}
	@media (orientation: landscape) and (max-height: 36rem) {
		.fashion {
			--least: 24rem;
		}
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
</style>
