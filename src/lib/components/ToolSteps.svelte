<script lang="ts">
	import type { ToolStep } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import { aside } from '../doubts.ts';
	import TargetLink from './TargetLink.svelte';

	/** Which step of a tool something takes, and what the program of the client does with a lower one. */
	let { steps, page }: { steps: ToolStep[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const to = aside();
	/** A step without a name is no line of a screen, and what was read is said at its end. */
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const shown = to ? steps.filter((s) => s.step.state === 'resolved') : steps;
	// svelte-ignore state_referenced_locally
	for (const { step, meaning } of to ? steps : []) {
		const title = page.m.systems.toolStep[meaning ?? 'named'];
		if (step.state !== 'resolved') to!.put(page.m.gap[step.state], [title]);
		else if (meaning) to!.put(page.m.about.works, [title]);
	}
</script>

{#each shown as { step, meaning }, i (i)}
	<p>{m.toolStep[meaning ?? 'named']}: <TargetLink target={step} {page} /> {#if meaning && !to}{m.program}{/if}</p>
{/each}
