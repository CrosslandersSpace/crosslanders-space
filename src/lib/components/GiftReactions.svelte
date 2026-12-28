<script lang="ts">
	import type { CharacterLore } from '../contracts/lore.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';
	import Labels from './Labels.svelte';
	import Matches from './Matches.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What a character says about gifts. Folded: it is long, and the words are a surprise in the game. */
	let { claim, page }: { claim: NonNullable<CharacterLore['giftReactions']>; page: PageContext } = $props();
	const m = $derived(page.m.listed);
</script>

<p class="note">{m.giftReactionsNote}</p>
<ClaimState block {claim} {page} />
{#if claim.value && claim.value.length > 0}<details>
	<summary>{m.showTexts}</summary>
	{#each claim.value as { to, oneOf }, i (i)}
		{#if 'target' in to}<p class="part"><TargetLink target={to.target} {page} /></p>
		{:else if 'options' in to}<p class="part">{page.m.oneOf}</p><Matches targets={to.options} {page} />
		{:else}<div class="part">{page.m.condition}: <Labels labels={to.tags} conditions {page} /></div>{/if}
		<ul>
			{#each oneOf as script, j (j)}
				<li>{#each script as label, k (k)}<p><GameText word={page.labelOf(label)} {page} /></p>{/each}</li>
			{/each}
		</ul>
	{/each}
</details>{/if}
