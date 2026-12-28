<script lang="ts">
	import type { Opener } from '../contracts/openings.ts';
	import type { ClaimState } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The levels and quests that open something, each with a mark where that is not proven. */
	let { by, page }: { by: { opener: Opener; state: ClaimState }[]; page: PageContext } = $props();
	const m = $derived(page.m.openings);
</script>

<ul>
	{#each by as { opener, state }, i (i)}
		<li>
			<TargetLink target={opener.target} {page} />
			{#if 'level' in opener}
				– <Digits text={`${page.m.level} ${opener.level}`} {page} />
			{:else if opener.as === 'reward'}
				– {m.reward}
			{:else if opener.stage !== null}
				– <Digits text={`${m.step} ${opener.stage + 1}`} {page} />
			{/if}
			{#if state !== 'confirmed_source'}({page.m.systems.mark[state]}){/if}
		</li>
	{/each}
</ul>
