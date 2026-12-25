<script lang="ts">
	import type { EntityRef, Objective } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	let {
		quest,
		objective,
		page
	}: {
		quest: EntityRef;
		objective: Pick<Objective, 'position' | 'hintArgs'>;
		page: PageContext;
	} = $props();
	const hint = $derived(page.hintOf(quest, objective));
	const fallback = $derived(
		hint?.parts.map((p) => ('text' in p ? p.fallback : null)).find((f) => f !== null)
	);
	const inferred = $derived(hint?.parts.some((p) => 'text' in p && p.inferred));
</script>

<!-- The parts stay on one line: a space between them would change the text. -->
{#if hint}
	<p class="hint" lang={fallback ?? page.locale}>
		{#each hint.parts as part, i (i)}{#if !('text' in part)}<span class="unknown"
					>[{page.m.gap[part.gap]}]</span
				>{:else if part.inferred}<span class="inferred">{part.text}</span
				>{:else}{part.text}{/if}{/each}
		{#if fallback}<small>[{fallback}]</small>{/if}
	</p>
	<!-- In words, not only by the underline, so that everyone gets it. -->
	{#if inferred}<p class="note">{page.m.inferredHint}</p>{/if}
	{#if !hint.complete}<p class="note">{page.m.incompleteHint}</p>{/if}
{:else}
	<p class="unknown">{page.m.unknown}</p>
{/if}
