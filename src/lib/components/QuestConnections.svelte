<script lang="ts">
	import type { Connection } from '../contracts/quest-relations.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { conditionsOf } from '../quest-conditions.ts';
	import type { QuestPage } from '../server/read-model/read.ts';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Only what is confirmed and says how to come to what the quest gives: the level that lists it, and what has to be completed before. */
	let { quest, page }: { quest: Pick<QuestPage, 'connections' | 'rewards' | 'opens' | 'recipeUnlocks'>; page: PageContext } = $props();
	const m = $derived(page.m);
	/** Once is what everybody expects. */
	const isOnce = ({ quantity }: Connection) => quantity === null || (quantity.state === 'given' && quantity.value === 1);
</script>

{#each conditionsOf(quest) as { kind, rows } (kind)}
	<h2>{m.questMap.relation[kind]}</h2>
	{#if kind === 'listed_at_level'}<p class="note">{m.questMap.levelNote}</p>{/if}
	<ul class="links">
		{#each rows as row, i (i)}
			<li>
				{#if row.target && (row.condition === undefined || row.target.state === 'resolved')}<TargetLink target={row.target} {page} />{/if}
				{#if row.condition !== undefined}{m.condition}{/if}
				{#if !isOnce(row) && row.quantity}{quantityText(row.quantity, m)}{/if}
				{#if row.level !== null}({m.level} {row.level}){/if}
				<Tags tags={row.condition ?? null} inline {page} />
			</li>
		{/each}
	</ul>
{/each}
