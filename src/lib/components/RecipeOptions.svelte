<script lang="ts">
	import type { Target, WebRecipe } from '../contracts/web.ts';
	import { joinRows, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import { seenOf } from '../seen.ts';
	import ClaimState from './ClaimState.svelte';
	import Aside from './Aside.svelte';
	import Mention from './Mention.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import Things from './Things.svelte';

	/** What a recipe makes, what it takes and where, as pictures. */
	let { recipe, page }: { recipe: WebRecipe; page: PageContext } = $props();
	const pictureOf = pictures();
	const m = $derived(page.m);
	const LIMIT = 10;
	/** Without a value and a reason there is nothing to say beyond that no station is stated. */
	const stations = $derived((recipe.stations ?? []).filter((c) => c.value || c.reasons.length > 0));
	type Shown = { target: Target; count: number };
	/** By the thing and not by its name: two stations with one name stay two. */
	const keyOf = (target: Target) => (target.state === 'resolved' && page.wordOf(target.ref) ? target.ref.id : null);
	const shown = (targets: Target[]): Shown[] =>
		joinRows(targets.map((target) => ({ target })), 'target', keyOf).map(({ row, count }) => ({ target: row.target, count }));
	const seen = $derived(seenOf(recipe, ['shown_at_station']));
	const several = $derived(recipe.options.length > 1);
</script>

<h2>{m.output}</h2>
<p class="things"><Mention target={recipe.output} picture={pictureOf(recipe.output)} amount={quantityText(recipe.outputQuantity, m)} {page} /></p>
{#if several}<Aside words={m.recipeWays(recipe.options.length)} />{/if}
{#each recipe.options as option, i (option.option)}
	<h2>{m.costs}{several ? ` (${i + 1})` : ''}</h2>
	<Things slots={option.costs} {page} />
	{#if option.station.state !== 'not_given'}<p class="things">{m.station}: <Mention target={option.station} picture={pictureOf(option.station)} {page} /></p>{/if}
{:else}
	<h2>{m.costs}</h2>
	<p class="unknown">{m.noInformation}</p>
{/each}
{#snippet items(targets: Shown[])}
	<p class="things">{#each targets as { target, count }, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{#if count > 1}<small>{` ${m.sameEntries(count)}`}</small>{/if}{/each}</p>
{/snippet}
{#if stations.length > 0 || seen.length > 0}
	<h2>{m.itemLinks.stations}</h2>
	{#each stations.map((claim) => ({ claim, targets: shown(claim.value ?? []) })) as { claim, targets }, i (i)}
		<ClaimState block {claim} {page} />
		{#if targets.length > 0}{@render items(targets.slice(0, LIMIT))}{/if}
		{#if targets.length > LIMIT}
			<details>
				<summary>{m.more(targets.length - LIMIT)}</summary>
				{@render items(targets.slice(LIMIT))}
			</details>
		{/if}
	{/each}
	<SeenAnswers facts={seen} {page} />
{/if}
{#if recipe.stations === undefined}<Aside words={m.questMap.notInRelease(m.itemLinks.stationsField)} />{/if}

<style>
	h2 {
		margin: 0.75rem 0 0.35rem;
		font-size: 1rem;
	}
	.things {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.15rem 0.35rem;
		margin: 0;
	}
</style>
