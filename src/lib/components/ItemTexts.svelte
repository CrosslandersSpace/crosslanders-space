<script lang="ts">
	import { hasNameGap } from '../contracts/name-gap.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import type { SeenInGame } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Fold from './Fold.svelte';
	import GameText from './GameText.svelte';
	import SeenAnswers from './SeenAnswers.svelte';

	/** What the game says about using an item and when one looks at it. `description`: what the page has said already. */
	let { item, description, only, page }: { item: ItemFacts & SeenInGame; description: string | null; /** Only this half. */ only?: 'use' | 'look'; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	const seen = $derived(seenOf(item, ['works_as_text_says']).map((fact) => ({ fact, word: fact.text?.state === 'resolved' ? page.labelOf(fact.text) : null })));
	const seenOfText = (word: Shown) => seen.filter((s) => s.word !== null && sameWord(s.word, word)).map((s) => s.fact);
	/** About a text that a visitor does not get. */
	const seenAlone = $derived(seen.filter((s) => s.word === null).map((s) => s.fact));
	/** Each text once. One that is the description is said again only for an answer about it. If a use is sure for one setting, the text needs no doubt beside it. */
	const uses = $derived(
		(item.howToUse ?? [])
			.map((claim) => ({ claim, word: claim.value && page.labelOf(claim.value) }))
			.sort((a, b) => Number(b.claim.state === 'confirmed_source') - Number(a.claim.state === 'confirmed_source'))
			.filter(({ word }, i, all) => all.findIndex((o) => sameWord(o.word, word)) === i && (!isSaid(word) || seenOfText(word).length > 0))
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

{#if only !== 'look' && (uses.length > 0 || seenAlone.length > 0)}
	<Fold title={m.howToUse}>
	{#each uses as { claim, word }, i (i)}
		<p><GameText {word} {page} /> <ClaimState {claim} {page} /></p>
		<SeenAnswers facts={seenOfText(word)} {page} />
	{/each}
	<SeenAnswers facts={seenAlone} {page} />
	</Fold>
{/if}
{#if only !== 'use' && looks.length > 0}
	<Fold title={m.inspect}>
	<ul>
		{#each looks as word, i (i)}<li><GameText {word} {page} /></li>{/each}
	</ul>
	<Aside words={looks.length > 1 ? m.inspectOpen : m.inspectWhen} />
	</Fold>
{/if}
{#if hasGap && only !== 'use'}<Aside words={page.m.systems.template} />{/if}
