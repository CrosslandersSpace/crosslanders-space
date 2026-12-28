<script lang="ts">
	import type { ToolStep } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** Which step of a tool something takes, and what the program of the client does with a lower one. */
	let { steps, page }: { steps: ToolStep[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
</script>

{#each steps as { step, meaning }, i (i)}
	<p>{m.toolStep[meaning ?? 'named']}: <TargetLink target={step} {page} /> {#if meaning}{m.program}{/if}</p>
{/each}
