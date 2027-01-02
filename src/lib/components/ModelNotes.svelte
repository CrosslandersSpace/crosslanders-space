<script lang="ts">
	import type { Messages } from '../messages.ts';
	import { NO_VIEWS, type ModelViews } from '../models/views.ts';

	/** What is said about the other ways to see a thing, behind the question mark. */
	let { views = NO_VIEWS, m }: { views?: ModelViews; m: Messages } = $props();
	const t = $derived(m.models);
</script>

<p class="note" data-part="size-note" hidden={!views.sizeNote}>{views.sizeNote}</p>
<p class="note" data-part="dark-note" hidden={!views.lamp}>{t.darkNote}</p>
<p class="note" data-part="moves-note" hidden>{t.movesNote}</p>
{#if views.lacks}<p class="note">{views.lacks}</p>{/if}
<p class="note" data-part="same-note" hidden={!views.same}>{t.sameNote}</p>

<style>
	/* Also where a rule of the place gives them a way to be shown. */
	[hidden] {
		display: none;
	}
</style>
