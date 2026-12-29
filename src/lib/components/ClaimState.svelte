<script lang="ts">
	import { claimWords, doubtMark, sameSureness, type Sureness } from '../claims.ts';
	import { EMPTY_CLAIM_STATES } from '../contracts/systems.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * How sure a value is, in words. What was read from the game files has none: the page says that
	 * once. `block`: in a line of its own. `said`: what the list has explained above its rows; here a
	 * short mark is left of it. `about`: whose value it is, if the title of the part does not say it. On a screen of the game
	 * all of it is put aside, and only a value that is not proven has a word beside it.
	 */
	let {
		claim,
		block = false,
		said = [],
		about,
		page
	}: { claim: Sureness; block?: boolean; said?: Sureness[]; about?: string; page: PageContext } = $props();
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const there = putAside(claimWords(claim, page.m), about === undefined ? undefined : [about]);
	const m = $derived(page.m.systems);
	const words = $derived.by(() => {
		if (there) return doubtMark(claim.state, page.m);
		const all = claimWords(claim, page.m, !block);
		if (all !== '' && said.some((s) => sameSureness(s, claim)))
			// In brackets behind a value, and alone in place of one.
			return (EMPTY_CLAIM_STATES as readonly string[]).includes(claim.state) ? m.mark[claim.state] : `(${m.mark[claim.state]})`;
		return all;
	});
</script>

{#if words !== ''}
	<svelte:element this={block ? 'p' : 'span'} class="claim" data-state={claim.state}>{words}</svelte:element>
{/if}
