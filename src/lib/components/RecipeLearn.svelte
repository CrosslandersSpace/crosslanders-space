<script lang="ts">
	import type { Picture } from '../server/assets/shown.ts';
	import type { Learn } from '../server/read-model/learn.ts';
	import { openOf } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Giver from './Giver.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';

	/** How one gets the recipe: that is the first question about it. `page`: with the names in `learn`. */
	let { learn, faces = {}, page }: { learn: Learn; faces?: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const faceOf = (of: Learn['quests'][number]) => (of.state === 'resolved' ? (faces[of.ref.id] ?? null) : null);
</script>

<h2>{m.places.recipe.how}</h2>
{#each openOf(learn.prices, m).filter((words) => words !== m.item.forRecipeOpen) as words (words)}<Aside {words} about={m.places.recipe.how} />{/each}
<ul>
	{#each learn.levels as { of, level, sure }, i (i)}
		<li><Giver who={of} face={faceOf(of)} {page} /> <span>{m.level} {level}</span>{#if !sure}<ClaimState claim={{ state: 'candidate', reasons: [] }} {page} />{/if}</li>
	{/each}
	{#each learn.quests as target, i (i)}<li>{m.method.quest_reward}: <TargetLink {target} {page} /></li>{/each}
	{#each learn.prices as { via, costs }, i (i)}
		<li>
			<span>{m.method.buy}</span>
			{#if via.state === 'resolved'}<Giver who={via} face={faceOf(via)} sells {page} />{/if}
			{#if costs?.length}<Things slots={costs} {page} />{/if}
		</li>
	{/each}
	{#if learn.levels.length + learn.quests.length + learn.prices.length === 0}<li class="unknown">{m.unknown}</li>{/if}
</ul>

<style>
	h2 {
		margin: 0.75rem 0 0.35rem;
		font-size: 1rem;
	}
	ul {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	ul li > :global(a) {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.6rem;
		margin: 0;
	}
</style>
