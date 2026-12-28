<script lang="ts">
	import type { Objective } from '../contracts/web.ts';
	import { nothingProven, objectiveLines } from '../display.ts';
	import type { Hint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';

	/** Once for all objectives of a page: what the marks in them mean, and how far their conditions go. */
	let {
		objectives,
		hints = [],
		page
	}: { objectives: Pick<Objective, 'kind' | 'things' | 'numbers' | 'named'>[]; hints?: (Hint | null)[]; page: PageContext } = $props();
	const m = $derived(page.m);
</script>

{#if hints.some((h) => h?.parts.some((p) => 'text' in p && p.inferred))}<p class="note">{m.inferredHint}</p>{/if}
{#if hints.some((h) => h && !h.complete)}<p class="note">{m.incompleteHint}</p>{/if}
{#if objectives.some((o) => objectiveLines(o).length > 0)}<p class="note">{m.objectiveOpen}</p>{/if}
{#if objectives.some(nothingProven)}<p class="note">{m.objectiveNothing}</p>{/if}
