<script lang="ts">
	import type { Feature, OpenedPart } from '../contracts/openings.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What comes with a feature, as far as the game says it. Nothing at all if it does not. */
	let { feature, page }: { feature: Feature; page: PageContext } = $props();
	const m = $derived(page.m.openings);
	const knownOf = (recipes: OpenedPart['recipes']) => (recipes?.refs ?? []).filter((r) => r.state === 'resolved');
</script>

{#if feature.opens && feature.opens.length > 0}
	<p class="part">{m.opens}:</p>
	<ul>
		{#each feature.opens as { what, count, station, recipes }, i (i)}
			<li>
				<Digits text={m.part[what](count)} {page} />
				{#if station && station.state !== 'not_given'}· {m.made} <TargetLink target={station} {page} />{/if}
				{#if knownOf(recipes).length > 0}·
					{#each knownOf(recipes) as target, j (j)}{j > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}
					{#if recipes!.state === 'candidate'}<ClaimState claim={{ state: 'candidate', reasons: [] }} {page} />{/if}
				{/if}
			</li>
		{/each}
	</ul>
{:else if feature.opens}<p class="note">{m.nothing}</p>{/if}
{#if feature.use}<p>{m.opens}: {m.use[feature.use]} <span class="note">({m.useNote})</span></p>{/if}
