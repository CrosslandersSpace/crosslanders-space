<script lang="ts">
	import type { Messages } from '../messages.ts';
	import { NO_VIEWS, type ModelViews } from '../models/views.ts';

	/** The buttons for the other ways to see a thing. Without `views` they wait for a script that knows the thing. Signs, so that all of them have room in one row in every language. */
	let { views = NO_VIEWS, m }: { views?: ModelViews; m: Messages } = $props();
	const t = $derived(m.models);
</script>

<div class="choices" role="group" aria-label={t.views} data-part="views">
	<!-- Of a gesture: the script knows whether it is one, and how many take part. -->
	<button type="button" data-part="play" aria-pressed="false" hidden title={t.play}><svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M7 4l13 8-13 8z" /><path class="hold" d="M6 4h4v16H6zm8 0h4v16h-4z" /></svg><span class="raw">{t.play}</span></button>
	<button type="button" data-part="swap" hidden title={t.swap}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v3h11v2.500H8v3L3 8.250zM16 11.500v3H5V17h11v3l5-4.250z" /></svg><span class="raw">{t.swap}</span></button>
	<button type="button" data-part="same" aria-pressed="false" hidden={!views.same} title={t.same}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM4 8.500h6V15H9v7H5v-7H4zM13 12h8v10h-8z" /></svg><span class="raw">{t.same}</span></button>
	<button type="button" data-part="cells" aria-pressed="false" hidden={!views.cells} title={t.showCells}><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M3 3h18v18H3zm2 2v6h6V5zm8 0v6h6V5zm-8 8v6h6v-6zm8 0v6h6v-6z" /></svg><span class="raw">{t.showCells}</span></button>
	<button type="button" data-part="dark" data-lamp={views.lamp ?? ''} aria-pressed="false" hidden={!views.lamp} title={t.dark}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" /></svg><span class="raw">{t.dark}</span></button>
	<button type="button" data-part="lamp" aria-pressed="true" hidden={views.lamp !== 'switch'} title={t.lamp}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2zM8.500 18.500h7V20h-7zM10 21h4v1.500h-4z" /></svg><span class="raw">{t.lamp}</span></button>
	<!-- Few things have it: the script knows which. -->
	<button type="button" data-part="moves" aria-pressed="false" hidden title={t.moves}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 0 1 7.400 5H22l-4 5-4-5h3.200A5.800 5.800 0 0 0 7.500 8.400L6 6.800A8 8 0 0 1 12 4zM6 10l4 5H6.800a5.800 5.800 0 0 0 9.700.600L18 17.200A8 8 0 0 1 4.600 15H2z" /></svg><span class="raw">{t.moves}</span></button>
</div>

<style>
	.choices {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.35rem;
		margin-block: 0 0.5rem;
	}
	button {
		display: grid;
		place-content: center;
		width: 2.75rem;
		padding: 0;
		border: 1px solid var(--control);
		border-radius: 50%;
		color: var(--ink);
		background: var(--paper);
		cursor: pointer;
	}
	svg {
		width: 1.5rem;
		fill: currentColor;
	}
	/* While it plays, a press holds it. */
	.choices :global([aria-pressed='true'] .go),
	.choices :global([aria-pressed='false'] .hold) {
		display: none;
	}
	button:hover {
		background: var(--chosen);
	}
	/* The script changes it: in the page as it comes some are not pressed. */
	.choices :global([aria-pressed='true']) {
		border-color: transparent;
		background: var(--chosen);
		box-shadow: inset 0 0 0 3px var(--ink);
	}
	[hidden] {
		display: none;
	}
</style>
