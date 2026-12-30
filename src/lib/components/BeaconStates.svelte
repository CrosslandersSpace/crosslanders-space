<script lang="ts">
	import type { BeaconStates } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import { placesInLists } from '../state-texts.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';

	/** The states that the lists below name, each once. The texts themselves stand in the lists. */
	let { claim, page }: { claim: BeaconStates; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	const d = $derived(page.m.details);
</script>

<h3>{m.beaconStates}</h3>
<ClaimState block {claim} {page} />
{#if claim.value}
	<Aside words={m.beaconNow} />
	<details>
		<summary>{m.beaconList(claim.value.length)}</summary>
		<ul>
			{#each claim.value as { title, body, shownIn }, i (i)}
				<li>
					{#if title}<strong><GameText word={page.labelOf(title)} {page} /></strong>{:else if body}<GameText word={page.labelOf(body)} {page} />{:else}<span class="unknown">{page.m.gap.not_given}</span>{/if}
					({placesInLists(shownIn)
						.map(({ list, from, to }) => (list === null ? m.inNoList(d.stateLevels(from, to)) : m.inList(list + 1, d.stateLevels(from, to))))
						.join(page.m.systems.space === '' ? '、' : '; ')})
				</li>
			{/each}
		</ul>
	</details>
{/if}
