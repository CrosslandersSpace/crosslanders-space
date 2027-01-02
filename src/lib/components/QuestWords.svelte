<script lang="ts">
	import type { Periods } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';

	/** Words for a period, as names of the game files have them. They are no rule. */
	let { claim, about, page }: { claim: Periods; /** Whose value it is: see `ClaimState`. */ about?: string; page: PageContext } = $props();
	const m = $derived(page.m.details);
</script>

{#if claim.value}{m.namedAs}: {claim.value.map((p) => m.period[p]).join(page.m.search.between)} –{/if}
<ClaimState {claim} {about} {page} />
