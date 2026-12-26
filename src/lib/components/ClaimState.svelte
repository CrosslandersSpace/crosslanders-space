<script lang="ts">
	import { sameSureness, type Sureness } from '../claims.ts';
	import { EMPTY_CLAIM_STATES } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * How sure a value is, in words. What was read from the game files has none: the page says that
	 * once. `block`: in a line of its own. `said`: what the list has explained above its rows; here a
	 * short mark is left of it.
	 */
	let {
		claim,
		block = false,
		said = [],
		page
	}: { claim: Sureness; block?: boolean; said?: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const words = $derived.by(() => {
		if (claim.state === 'confirmed_source' && claim.reasons.length === 0) return '';
		if (said.some((s) => sameSureness(s, claim)))
			// In brackets behind a value, and alone in place of one.
			return (EMPTY_CLAIM_STATES as readonly string[]).includes(claim.state) ? m.mark[claim.state] : `(${m.mark[claim.state]})`;
		const reasons = claim.reasons.map((r) => m.reason[r]);
		// The reason tells what is missing, so the general sentence would say it twice.
		if (claim.state === 'not_observed' && reasons.length > 0) return [...reasons, m.notNone].join(m.space);
		const state = !block && claim.state === 'not_observed' ? m.notStated : m.state[claim.state];
		return [state, ...reasons].filter((w) => w !== '').join(m.space);
	});
</script>

{#if words !== ''}
	<svelte:element this={block ? 'p' : 'span'} class="claim" data-state={claim.state}>{words}</svelte:element>
{/if}
