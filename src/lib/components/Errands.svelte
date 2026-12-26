<script lang="ts">
	import { aimsAtCondition, onlyValues, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ErrandList } from '../server/read-model/read.ts';
	import GameText from './GameText.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	let { lists, page }: { lists: ErrandList[]; page: PageContext } = $props();
	const m = $derived(page.m);
</script>

<p>{m.errandNote}</p>
{#each lists as { list, errands }, i (i)}
	<h2><GameText word={page.labelOf(list)} {page} /></h2>
	{#each errands as errand (errand.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: errand.ref }} {page} /></h3>
			<p>{m.questKind}: <GameText word={page.kindOf(errand.questKind)} otherwise={m.questKinds[errand.questKind]} {page} /></p>
			<h4>{m.objectives}</h4>
			<ul>
				{#each errand.objectives as o (o.position)}
					<li>
						{m.objectiveKind[o.kind]}:
						{#if !onlyValues(o)}
							{#if aimsAtCondition(o)}{m.condition}{:else}<TargetLink target={o.target} {page} />{/if}
							{quantityText(o.quantity, m)}
						{/if}
						<Tags tags={o.targetTags} {page} />
						<ObjectiveValues objective={o} {page} heading="h5" />
					</li>
				{:else}<li class="unknown">{m.noInformation}</li>{/each}
			</ul>
			<h4>{m.rewards}</h4>
			{#each errand.rewards as slots, j (j)}<Slots {slots} {page} />{:else}
				<p class="unknown">{m.noInformation}</p>
			{/each}
		</section>
	{/each}
{:else}<p class="unknown">{m.noInformation}</p>{/each}
