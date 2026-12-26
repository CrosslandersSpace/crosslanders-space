<script lang="ts">
	import { nothingProven, numberText, objectiveLines, type ObjectiveLine } from '../display.ts';
	import type { Objective } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What the objective says beyond its target. Nothing is shown for an export without these fields. `listed`: in a list, where a part is no heading. */
	let {
		objective,
		page,
		listed = false
	}: { objective: Pick<Objective, 'kind' | 'things' | 'numbers'>; page: PageContext; listed?: boolean } = $props();
	const m = $derived(page.m);
	/** What the line is about, and how its things combine. */
	const nameOf = (line: ObjectiveLine) => {
		const slot = m.valueSlot[line.slot];
		if ('number' in line || line.relation === 'is') return slot;
		return `${slot} (${line.relation === 'one_of' ? m.oneOf : m.role[line.relation]})`;
	};
	const groups = $derived(objectiveLines(objective));
</script>

{#each groups as { subject, lines } (subject)}
	<!-- A single subject needs no number. -->
	{#if subject !== null && groups.length > 1}
		{#if listed}<p class="part">{m.photoSubject(subject + 1)}</p>{:else}<h4>{m.photoSubject(subject + 1)}</h4>{/if}
	{/if}
	{#each lines as line, i (i)}
		<p>
			{nameOf(line)}:
			{#if 'number' in line}
				{numberText(line.number, m)}
			{:else}
				{#each line.things as thing, k (k)}
					{k > 0 ? ' / ' : ''}{#if 'label' in thing}<GameText word={page.labelOf(thing.label)} {page} />{:else}<TargetLink
							target={thing.target}
							{page}
						/>{/if}
				{/each}
			{/if}
		</p>
	{/each}
{/each}
<!-- A list says once, above it, how far these conditions go. -->
{#if !listed}
	{#if groups.length > 0}<p class="note">{m.objectiveOpen}</p>
	{:else if nothingProven(objective)}<p class="note">{m.objectiveNothing}</p>{/if}
{/if}
