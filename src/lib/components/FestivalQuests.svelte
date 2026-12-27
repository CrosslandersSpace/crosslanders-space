<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { FestivalQuest } from '../server/read-model/source.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * The likely quests of one festival. Those with one name share a line, with each of them behind it: they are quests
	 * of their own, and only a number of this site and who gives them tell them apart here.
	 */
	let { quests, page }: { quests: FestivalQuest[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const LIMIT = 10;
	const named = $derived(
		quests.flatMap((quest) => {
			const word = page.wordOf(quest.ref);
			return word ? [{ ...quest, word }] : [];
		})
	);
	const lines = $derived([...Map.groupBy(named, ({ word }) => JSON.stringify([word.text, word.fallback])).values()]);
	const rest = $derived(lines.slice(LIMIT));
</script>

{#snippet one({ ref, state, giver }: FestivalQuest, twin: boolean)}
	<TargetLink target={{ state: 'resolved', ref }} {page} />
	{#if twin}
		{m.systems.numberHere(ref.id)}
		{#if giver.state === 'resolved'}– {m.giver}: <TargetLink target={giver} {page} />{/if}
	{/if}
	{#if state}<ClaimState claim={{ state, reasons: [] }} {page} />{/if}
{/snippet}
{#snippet list(some: typeof lines)}
	<ul class="links">
		{#each some as same (same[0]!.ref.id)}
			<li>
				{#if same.length === 1}
					{@render one(same[0]!, false)}
				{:else}
					<details>
						<summary><GameText word={same[0]!.word} {page} /> {m.recorded.sameName(same.length)}</summary>
						<ul>
							{#each same as quest (quest.ref.id)}<li>{@render one(quest, true)}</li>{/each}
						</ul>
					</details>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if lines.some((same) => same.length > 1)}<p class="note">{m.recorded.sameNameNote}</p>{/if}
{@render list(lines.slice(0, LIMIT))}
{#if rest.length > 0}
	<details>
		<summary>{m.more(rest.flat().length)}</summary>
		{@render list(rest)}
	</details>
{/if}
{#if named.length < quests.length}<p class="note">{m.notListed(quests.length - named.length)}</p>{/if}
