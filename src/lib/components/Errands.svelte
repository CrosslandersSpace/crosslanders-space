<script lang="ts">
	import { aimsAtCondition, nothingProven, objectiveLines, onlyValues, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ErrandList } from '../server/read-model/read.ts';
	import GameText from './GameText.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	let { lists, page }: { lists: ErrandList[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const objectives = $derived(lists.flatMap((l) => l.errands.flatMap((e) => e.objectives)));
</script>

<p>{m.errandNote}</p>
{#if objectives.some((o) => objectiveLines(o).length > 0)}<p class="note">{m.objectiveOpen}</p>{/if}
{#if objectives.some(nothingProven)}<p class="note">{m.systems.nothingProven}</p>{/if}
{#each lists as { list, errands }, i (i)}
	<h2><GameText word={page.labelOf(list)} {page} /></h2>
	{#each errands as errand (errand.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: errand.ref }} {page} /></h3>
			<p>{m.questKind}: <GameText word={page.kindOf(errand.questKind)} otherwise={m.questKinds[errand.questKind]} {page} /></p>
			<p class="part">{m.objectives}</p>
			<ul>
				{#each errand.objectives as o (o.position)}
					<li>
						{m.objectiveKind[o.kind]}:
						{#if !onlyValues(o) && o.target.state === 'not_given' && o.quantity.state === 'not_given' && !aimsAtCondition(o)}
							<span class="unknown">{m.systems.aimUnknown}</span>
						{:else if !onlyValues(o)}
							{#if aimsAtCondition(o)}{m.condition}{:else}<TargetLink target={o.target} {page} />{/if}
							{quantityText(o.quantity, m)}
						{/if}
						<Tags tags={o.targetTags} {page} />
						<ObjectiveValues objective={o} {page} listed />
					</li>
				{:else}<li class="unknown">{m.noInformation}</li>{/each}
			</ul>
			<p class="part">{m.rewards}</p>
			{#each errand.rewards as slots, j (j)}<Slots {slots} {page} />{:else}
				<p class="unknown">{m.noInformation}</p>
			{/each}
		</section>
	{/each}
{:else}<p class="unknown">{m.noInformation}</p>{/each}
