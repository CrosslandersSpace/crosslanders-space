<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';

	/** What a short mark in the rows below means. `titles`: what the claims are about. */
	let { titles, claim, page }: { titles: string[]; claim: Sureness; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const reasons = $derived(claim.reasons.map((r) => m.reason[r]));
	const words = $derived(
		claim.state === 'not_observed' && reasons.length > 0 ? [...reasons, m.notNone] : [m.meaning[claim.state], ...reasons]
	);
</script>

<Aside words={words.join(m.space)} about={`${titles.join(page.m.search.between)} (${m.mark[claim.state]})`} />
