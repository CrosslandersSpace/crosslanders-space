<script lang="ts">
	import type { BuildingLimits } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import Tags from './Tags.svelte';

	/** How many things there can be in a home or a waystation, by the level of its progression. */
	let { claim, page }: { claim: BuildingLimits; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	/** More steps than these are folded: the first and the last number say most of it. */
	const OPEN_STEPS = 6;
	type Limit = NonNullable<BuildingLimits['value']>['limits'][number];
	/** Several texts can have the same words. */
	const wordsOf = ({ full, texts }: Limit) => [...new Map([full, ...texts].map((t) => page.labelOf(t)).map((w) => [JSON.stringify(w), w])).values()];
</script>

{#snippet steps(levels: Limit['levels'])}
	<ul>{#each levels as { from, number } (from)}<li><Digits text={m.limitFrom(from, number)} {page} /></li>{/each}</ul>
{/snippet}

{#if claim.value}
	<h3>{m.limits[claim.value.area]}</h3>
	<Aside words={m.limitsNote} />
	{#each claim.value.counted as tags, i (i)}<div class="line">{m.limitsCounted}<Tags {tags} inline {page} /></div>{/each}
	{#each claim.value.limits as limit, i (i)}
		<div class="part">{m.limitFor}<Tags tags={limit.tags} inline {page} /></div>
		{#if limit.levels.length > OPEN_STEPS}
			<details>
				<summary><Digits text={m.limitSpan(limit.levels[0]!.number, limit.levels.at(-1)!.number)} {page} /></summary>
				{@render steps(limit.levels)}
			</details>
		{:else}{@render steps(limit.levels)}{/if}
		<p>{m.limitWords}:</p>
		<ul>{#each wordsOf(limit) as word, j (j)}<li><GameText {word} {page} /></li>{/each}</ul>
	{/each}
{/if}
<ClaimState block {claim} {page} />
