<script lang="ts">
	import type { ClaimReason, ClaimState } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * How sure a value is, in words. What was read from the game files has none: the page says that
	 * once. `block`: in a line of its own.
	 */
	let {
		claim,
		block = false,
		page
	}: { claim: { state: ClaimState; reasons: ClaimReason[] }; block?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const state = $derived(!block && claim.state === 'not_observed' ? m.notStated : m.state[claim.state]);
	const words = $derived([state, ...claim.reasons.map((r) => m.reason[r])].filter((w) => w !== '').join(' '));
</script>

{#if words !== ''}
	<svelte:element this={block ? 'p' : 'span'} class="claim" data-state={claim.state}>{words}</svelte:element>
{/if}
