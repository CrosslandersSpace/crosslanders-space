<script lang="ts">
	import type { ClaimState } from '../contracts/systems.ts';
	import { partAround, putAside } from '../doubts.ts';

	/** A sentence about how sure something is or where it is from. On a screen of the game it stands at the end, elsewhere here. `state`: of a value that is missing. */
	let { words, about, state }: { words: string; about?: string; state?: ClaimState } = $props();
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const there = putAside(words, about === undefined ? partAround() : [about]);
</script>

{#if !there && words !== ''}<p class={state ? 'claim' : 'note'} data-state={state}>{about === undefined ? '' : `${about}: `}{words}</p>{/if}
