<script lang="ts">
	import { hasNameGap } from '../contracts/name-gap.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';

	/** What the game says about using an item and when one looks at it. `description`: what the page has said already. */
	let { item, description, page }: { item: ItemFacts; description: string | null; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	/** Each text once. If a use is sure for one setting, the text needs no doubt beside it. */
	const uses = $derived(
		(item.howToUse ?? [])
			.map((claim) => ({ claim, word: claim.value && page.labelOf(claim.value) }))
			.sort((a, b) => Number(b.claim.state === 'confirmed_source') - Number(a.claim.state === 'confirmed_source'))
			.filter(({ word }, i, all) => all.findIndex((o) => sameWord(o.word, word)) === i && !isSaid(word))
	);
	const looks = $derived(
		(item.inspectTexts ?? [])
			.map((label) => page.labelOf(label))
			.filter((word, i, all) => all.findIndex((o) => sameWord(o, word)) === i && !isSaid(word))
	);
	type Shown = ReturnType<PageContext['labelOf']> | null;
	const wordsOf = (word: Shown) => (word && 'text' in word ? word.text : null);
	const sameWord = (a: Shown, b: Shown) => wordsOf(a) === wordsOf(b);
	const isSaid = (word: Shown) => description !== null && wordsOf(word) === description;
	const hasGap = $derived([...uses.map((u) => u.word), ...looks].some((w) => hasNameGap(wordsOf(w) ?? '')));
</script>

{#if uses.length > 0}
	<h2>{m.howToUse}</h2>
	{#each uses as { claim, word }, i (i)}
		<p><GameText {word} {page} /> <ClaimState {claim} {page} /></p>
	{/each}
{/if}
{#if looks.length > 0}
	<h2>{m.inspect}</h2>
	<ul>
		{#each looks as word, i (i)}<li><GameText {word} {page} /></li>{/each}
	</ul>
	<p class="note">{looks.length > 1 ? m.inspectOpen : m.inspectWhen}</p>
{/if}
{#if hasGap}<p class="note">{page.m.systems.template}</p>{/if}
