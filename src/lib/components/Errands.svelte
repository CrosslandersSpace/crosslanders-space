<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import { listsTwice } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ErrandList } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import Aim from './Aim.svelte';
	import GameText from './GameText.svelte';
	import ObjectiveNotes from './ObjectiveNotes.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';

	let { lists, page }: { lists: ErrandList[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const objectives = $derived(lists.flatMap((l) => l.errands.flatMap((e) => e.objectives)));
	/** Two with one name are told apart by their number. */
	const names = $derived(lists.flatMap((l) => l.errands.map((e) => page.nameOf(e.ref))));
	const isTwin = (ref: EntityRef) => names.filter((n) => n !== null && n === page.nameOf(ref)).length > 1;
</script>

<Aside words={m.errandNote} />
<ObjectiveNotes {objectives} {page} />
{#if lists.some((l) => l.errands.some((e) => e.rewards.some(listsTwice)))}<Aside words={m.listedTwice} />{/if}
{#each lists as { list, errands }, i (i)}
	<h2><GameText word={page.labelOf(list)} {page} /></h2>
	<div class="cards">
	{#each errands as errand (errand.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: errand.ref }} {page} />{#if isTwin(errand.ref)}{` ${m.systems.numberHere(errand.ref.id)}`}{/if}</h3>
			<p>{m.questKind}: <GameText word={page.kindOf(errand.questKind)} otherwise={m.questKinds[errand.questKind]} {page} /></p>
			<p class="part raw">{m.objectives}</p>
			<ul>
				{#each errand.objectives as o (o.position)}
					<li>
						{m.objectiveKind[o.kind]}:
						<Aim objective={o} matches={o.matches?.rows} rest={o.matches && o.matches.total > o.matches.rows.length ? { count: o.matches.total - o.matches.rows.length, href: page.pathOf(errand.ref) } : undefined} {page} />
						<ObjectiveValues objective={o} {page} listed />
					</li>
				{:else}<li class="unknown">{m.noInformation}</li>{/each}
			</ul>
			<p class="part">{m.rewards}</p>
			{#each errand.rewards as slots, j (j)}<Things {slots} {page} />{:else}
				<p class="unknown">{m.noInformation}</p>
			{/each}
		</section>
	{/each}
	</div>
{:else}<p class="unknown">{m.noInformation}</p>{/each}
