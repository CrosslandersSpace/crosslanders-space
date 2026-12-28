<script lang="ts">
	import type { Objective } from '../contracts/web.ts';
	import { nothingProven, objectiveLines } from '../display.ts';
	import type { Hint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';

	/** Once for all objectives of a page: what the marks in them mean, and how far their conditions go. */
	let {
		objectives,
		hints = [],
		page
	}: { objectives: Pick<Objective, 'kind' | 'things' | 'numbers' | 'named'>[]; hints?: (Hint | null)[]; page: PageContext } = $props();
	const m = $derived(page.m);
</script>

{#if hints.some((h) => h?.parts.some((p) => 'text' in p && p.inferred))}<Aside words={m.inferredHint} />{/if}
{#if hints.some((h) => h && !h.complete)}<Aside words={m.incompleteHint} />{/if}
{#if objectives.some((o) => objectiveLines(o).length > 0)}<Aside words={m.objectiveOpen} />{/if}
{#if objectives.some(nothingProven)}<Aside words={m.objectiveNothing} />{/if}
