<script lang="ts">
	import type { Messages } from '../messages.ts';
	import { NO_VIEWS, type ModelViews } from '../models/views.ts';

	/** The buttons for the other ways to see a thing. Without `views` they wait for a script that knows the thing (client/model-views.ts). */
	let { views = NO_VIEWS, m }: { views?: ModelViews; m: Messages } = $props();
	const t = $derived(m.models);
</script>

<div class="choices" role="group" aria-label={t.views} data-part="views">
	<button type="button" data-part="same" aria-pressed="false" hidden={!views.same}>{t.same}</button>
	<button type="button" data-part="cells" aria-pressed="false" hidden={!views.cells}>{t.showCells}</button>
	<button type="button" data-part="dark" data-lamp={views.lamp ?? ''} aria-pressed="false" hidden={!views.lamp}>{t.dark}</button>
	<button type="button" data-part="lamp" aria-pressed="true" hidden>{t.lamp}</button>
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
		padding: 0 0.8rem;
		border: 1px solid var(--control);
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.25;
		color: var(--ink);
		background: var(--paper);
		cursor: pointer;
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
