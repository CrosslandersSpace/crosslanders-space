<script lang="ts">
	import type { WebRecipe } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { costsOf } from '../prices.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Aside from './Aside.svelte';
	import PersonGifts from './PersonGifts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Recipes as tiles of what they make: each leads to the screen of that thing, and shows what it takes. What makes nothing with a name leads to its own page. */
	let { recipes, small, page }: { recipes: WebRecipe[]; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.places);
	const isTile = (r: WebRecipe) => r.output.state === 'resolved' && page.wordOf(r.output.ref) !== null;
	const things = $derived(
		recipes.filter(isTile).map(({ output, outputQuantity, options }) => {
			const [first] = options;
			const plain = first ? costsOf(first.costs) : null;
			const stations = [...new Set(options.flatMap((o) => (o.station.state === 'resolved' ? (page.spokenOf(o.station.ref) ?? []) : [])))];
			const line = [
				...(outputQuantity.state === 'given' && outputQuantity.value !== 1 ? [m.item.gets(String(outputQuantity.value))] : []),
				...stations,
				...(options.length > 1 ? [p.ways(options.length)] : [])
			].join(' · ');
			return { target: output, ...(line && { line }), ...(plain ? { price: { costs: plain, quantity: { state: 'not_given' } as const, others: false } } : first?.costs.length && { pay: first.costs }) };
		})
	);
	const others = $derived(recipes.filter((r) => !isTile(r)));
</script>

{#if recipes.some((r) => r.options.length > 1)}<Aside words={m.recipeWays(Math.max(...recipes.map((r) => r.options.length)))} />{/if}
<PersonGifts {things} {small} all {page} />
{#if others.length > 0}
	<ul class="links">{#each others as r (r.id)}<li><TargetLink target={{ state: 'resolved', ref: { type: 'recipe', id: r.id } }} {page} /></li>{/each}</ul>
{/if}
