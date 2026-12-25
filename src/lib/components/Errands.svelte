<script lang="ts">
	import { aimsAtCondition, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ErrandList } from '../server/read-model/read.ts';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	let { lists, page }: { lists: ErrandList[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const nameOf = (list: ErrandList['list']) => {
		const l = page.labelOf(list);
		return 'text' in l ? l.text : m.gap[l.gap];
	};
</script>

<p>{m.errandNote}</p>
{#each lists as { list, errands }, i (i)}
	<h2>{nameOf(list)}</h2>
	{#each errands as errand (errand.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: errand.ref }} {page} /></h3>
			<h4>{m.objectives}</h4>
			<ul>
				{#each errand.objectives as o (o.position)}
					<li>
						{m.objectiveKind[o.kind]}:
						{#if aimsAtCondition(o)}{m.condition}{:else}<TargetLink target={o.target} {page} />{/if}
						{quantityText(o.quantity, m)}
						<Tags tags={o.targetTags} {page} />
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
