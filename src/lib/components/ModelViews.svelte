<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { ModelViews } from '../models/views.ts';

	/** The buttons for the other ways to see a thing. Without `views` they wait for a script that knows the thing (client/model-views.ts). */
	let { views = { same: null, cells: false, lamp: null, size: '', sizeNote: '' }, m }: { views?: ModelViews; m: Messages } = $props();
	const t = $derived(m.models);
</script>

<div class="steps" role="group" aria-label={t.sizes} data-part="views">
	<button type="button" data-size="near" aria-pressed="true" hidden={views.same === null}>{t.near}</button>
	<button type="button" data-size="same" aria-pressed="false" hidden={views.same === null}>{views.same ?? t.sizes}</button>
	<button type="button" data-part="cells" aria-pressed="true" hidden={!views.cells}>{t.showCells}</button>
	<button type="button" data-part="dark" data-lamp={views.lamp ?? ''} aria-pressed="false" hidden={!views.lamp}>{t.dark}</button>
	<button type="button" data-part="lamp" aria-pressed="true" hidden>{t.lamp}</button>
</div>
<p data-part="size" hidden={!views.size}>{views.size}</p>
<p class="note" data-part="size-note" hidden={!views.sizeNote}>{views.sizeNote}</p>
<p class="note" data-part="dark-note" hidden>{t.darkNote}</p>
<p class="note" data-part="same-note" hidden>{t.sameNote}</p>

<style>
	/* The script changes it: in the page as it comes some are not pressed. */
	.steps :global([aria-pressed='true']) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 3px var(--ink);
	}
	/* Also where a rule of the place gives them a way to be shown. */
	[hidden] {
		display: none;
	}
</style>
