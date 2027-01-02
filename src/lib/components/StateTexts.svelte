<script lang="ts">
	import type { StateTexts } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import { groupStateTexts } from '../state-texts.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';

	let { claim, page }: { claim: StateTexts; page: PageContext } = $props();
	const m = $derived(page.m.details);
	const lists = $derived(groupStateTexts(claim.value ?? []));
</script>

<h3>{m.stateTexts}</h3>
<ClaimState block {claim} {page} />
{#if lists.length > 0}<Aside words={m.stateTextsNote} />{/if}
{#each lists as { numbers, levels } (numbers[0])}
	<details>
		<summary>{m.stateList(numbers.join(page.m.search.between))}</summary>
		<ul>
			{#each levels as { from, to, title, body } (from)}
				<li>
					{m.stateLevels(from, to)}:
					{#if title}<strong><GameText word={page.labelOf(title)} {page} /></strong>{/if}
					{#if body}<p><GameText word={page.labelOf(body)} {page} /></p>{/if}
					{#if !title && !body}<span class="unknown">{page.m.gap.not_given}</span>{/if}
				</li>
			{/each}
		</ul>
	</details>
{/each}
