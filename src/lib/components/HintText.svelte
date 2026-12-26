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

<!-- The parts stay on one line: a space between them would change the text. Each has its own language. -->
{#if hint}
	<p class="hint">
		{#each hint.parts as part, i (i)}{#if !('text' in part)}<span class="unknown"
					>[{page.m.gap[part.gap]}]</span
				>{:else}<span class={{ inferred: part.inferred }} lang={part.fallback ?? page.locale}>{part.text}</span
				>{/if}{/each}
		{#if fallback}<small>[{fallback}]</small>{/if}
		<!-- In words, not only by the underline, so that everyone gets it. ObjectiveNotes explains them. -->
		{#if inferred}<span class="unknown">({page.m.inferredMark})</span>{/if}
		{#if !hint.complete}<span class="unknown">({page.m.incompleteMark})</span>{/if}
	</p>
{:else}
	<p class="unknown">{page.m.unknown}</p>
{/if}
