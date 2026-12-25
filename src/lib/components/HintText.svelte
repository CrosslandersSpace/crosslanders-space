<script lang="ts">
	import type { Objective, WebQuest } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	let { quest, objective, page }: { quest: WebQuest; objective: Objective; page: PageContext } =
		$props();
	const hint = $derived(page.hintOf(quest, objective));
</script>

{#if hint}
	{#each hint.parts as part, i (i)}
		{#if 'text' in part}
			{part.text}{#if part.fallback}<small>[{part.fallback}]</small>{/if}
		{:else}
			<span class="unknown">[{page.m.gap[part.gap]}]</span>
		{/if}
	{/each}
	{#if !hint.complete}<small>({page.m.incompleteHint})</small>{/if}
{:else}
	<span class="unknown">{page.m.unknown}</span>
{/if}
