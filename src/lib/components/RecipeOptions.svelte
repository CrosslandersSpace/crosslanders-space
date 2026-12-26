<script lang="ts">
	import type { WebRecipe } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `level`: of the headings, one below the heading this stands under. */
	let { recipe, level, page }: { recipe: WebRecipe; level: 2 | 3; page: PageContext } = $props();
	const m = $derived(page.m);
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
