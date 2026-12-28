<script lang="ts">
	import type { Messages } from '../messages.ts';
	import { NO_VIEWS, type ModelViews } from '../models/views.ts';

	/** What is said about the other ways to see a thing, below the picture. */
	let { views = NO_VIEWS, m }: { views?: ModelViews; m: Messages } = $props();
	const t = $derived(m.models);
</script>

<p data-part="size" hidden={!views.size}>{views.size}</p>
<p class="note" data-part="size-note" hidden={!views.sizeNote}>{views.sizeNote}</p>
<p class="note" data-part="dark-note" hidden>{t.darkNote}</p>
<p class="note" data-part="same-note" hidden>{t.sameNote}</p>

<style>
	/* Also where a rule of the place gives them a way to be shown. */
	[hidden] {
		display: none;
	}
</style>
