<script lang="ts">
	import type { StatedPeriod } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';

	import Aside from './Aside.svelte';

	/** How often something comes, only where a text of the game says so. `noted`: the page has the note already. */
	let { periods = [], noted = false, page }: { periods?: StatedPeriod[] | undefined; noted?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.periods);
</script>

{#if periods.length > 0}
	<p>{#each periods as { period, meaning, about }, i (i)}{i > 0 ? page.m.search.between : ''}{m.about[about]}: <strong>{m.meaning[meaning](m.period[period])}</strong>{/each}</p>
	{#if !noted}<Aside words={m.note} />{/if}
{/if}
