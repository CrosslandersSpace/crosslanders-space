<script lang="ts">
	import type { StepEnd } from '../contracts/quest-relations.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** With what a step ends whose words speak of another day. */
	let { ends, page }: { ends: StepEnd; page: PageContext } = $props();
	const m = $derived(page.m.periods.ends);
</script>

{#if ends.kind === 'quest_completed'}{m.quest} <TargetLink target={ends.quest} {page} />
{:else if ends.kind === 'unlock_owned'}{m.unlock}{#if ends.listedBy.length > 0}{page.m.systems.space}{m.listedBy} {#each ends.listedBy as target, i (i)}{i > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}{` (${page.m.systems.mark.candidate})`}{/if}
{:else}{m.other}{/if}
