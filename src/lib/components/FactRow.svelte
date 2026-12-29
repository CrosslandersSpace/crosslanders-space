<script lang="ts">
	import type { Snippet } from 'svelte';
	import { claimWords, type Sureness } from '../claims.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';

	/** A title with its value and how sure that is. Without a value (`has`) it is no line of a screen of the game, but is said at its end. */
	let { title, claim, has, as = 'p', said = [], page, children }: { title: string; claim: Sureness; has: boolean; as?: 'p' | 'li'; said?: Sureness[]; page: PageContext; children?: Snippet } = $props();
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const gone = !has && putAside(claimWords(claim, page.m), [title]);
</script>

{#if !gone}
	<svelte:element this={as}>
		{title}:
		{@render children?.()}
		<ClaimState {claim} {said} about={title} {page} />
	</svelte:element>
{/if}
