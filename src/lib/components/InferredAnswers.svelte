<script lang="ts">
	import type { InferredFact, SeenWhat } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What was seen of another record that the game treats alike. It is never said as if it was seen of this one. */
	let { facts, page }: { facts: InferredFact[] | undefined; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	const titleOf = (what: InferredFact['what']) => (what === 'holding_limit' || what === 'one_stack' ? m.limits[what] : page.m.seen.ask[what as SeenWhat]);
</script>

{#each facts ?? [] as { what, value, seenOf }, i (i)}
	<p class="claim" data-inferred={what}>
		{m.inferred}: {titleOf(what)}: {#if typeof value === 'number'}<Digits text={String(value)} {page} />{:else}{value ? page.m.seen.yes : page.m.seen.no}{/if}{page.m.seen.end}
		{#if seenOf}{m.inferredFrom} <TargetLink target={seenOf} {page} />{page.m.seen.end}{/if}
		{m.inferredBasis}
	</p>
{/each}
