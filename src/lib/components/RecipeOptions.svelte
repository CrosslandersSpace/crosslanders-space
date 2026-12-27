<script lang="ts">
	import type { WebRecipe } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `level`: of the headings, one below the heading this stands under. */
	let { recipe, level, page }: { recipe: WebRecipe; level: 2 | 3; page: PageContext } = $props();
	const m = $derived(page.m);
	const LIMIT = 10;
	/** Without a value and a reason there is nothing to say beyond that no station is stated. */
	const stations = $derived((recipe.stations ?? []).filter((c) => c.value || c.reasons.length > 0));
	const several = $derived(recipe.options.length > 1);
</script>

<p>{m.output}: <TargetLink target={recipe.output} {page} /> <Digits text={quantityText(recipe.outputQuantity, m)} {page} /></p>
{#if several}<p>{m.recipeWays(recipe.options.length)}</p>{/if}
{#each recipe.options as option, i (option.option)}
	<svelte:element this={`h${level}`}>{m.costs}{several ? ` (${i + 1})` : ''}</svelte:element>
	{#if option.station.state !== 'not_given'}
		<p>{m.station}: <TargetLink target={option.station} {page} /></p>
	{/if}
	<Slots slots={option.costs} {page} />
{:else}
	<svelte:element this={`h${level}`}>{m.costs}</svelte:element>
	<p class="unknown">{m.noInformation}</p>
{/each}
{#if level === 2}
	{#if stations.length > 0}
		<h2>{m.itemLinks.stations}</h2>
		{#each stations as claim, i (i)}
			<ClaimState block {claim} {page} />
			{#if claim.value}
				<ul class="links">
					{#each claim.value.slice(0, LIMIT) as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}
				</ul>
				{#if claim.value.length > LIMIT}
					<details>
						<summary>{m.more(claim.value.length - LIMIT)}</summary>
						<ul class="links">
							{#each claim.value.slice(LIMIT) as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}
						</ul>
					</details>
				{/if}
			{/if}
		{/each}
	{:else if recipe.stations === undefined}
		<p class="unknown">{m.questMap.notInRelease(m.itemLinks.stationsField)}</p>
	{/if}
{/if}
