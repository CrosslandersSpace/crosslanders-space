<!-- No space at the end: a bracket can follow. -->
<script lang="ts">
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';

	/**
	 * Labels of the game in a line. Several with one name have it once, and those without a name are counted, with their
	 * numbers behind an opening part: so this cannot stand inside a `<p>`. `conditions`: they are what a condition asks for.
	 */
	let { labels, conditions = false, page }: { labels: LabelRef[]; conditions?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	/** Of those that the game has no word for. */
	const numbers = $derived(labels.flatMap((l) => ('label' in l && l.state === 'no_text' ? [l.label] : [])));
	/** A single one takes no more room with its number than without. */
	const counted = $derived(numbers.length > 1);
	const words = $derived(
		labels
			.filter((l) => !counted || l.state !== 'no_text' || !('label' in l))
			.map((l) => ('label' in l && l.state === 'no_text' ? { text: m.unnamedLabel(l.label), fallback: null, ours: true } : page.labelOf(l)))
	);
	const named = $derived(
		[...Map.groupBy(words, (w) => ('text' in w ? JSON.stringify([w.text, w.fallback]) : w)).values()].map((same) => ({
			word: same[0]!,
			count: same.length
		}))
	);
</script>

{#each named as { word, count }, i (i)}{i > 0 ? ' / ' : ''}<GameText {word} {page} />{#if count > 1}{` ${m.sameTags(count)}`}{/if}{/each}{#if counted}
	<details class="names">
		<summary>{(conditions ? m.namelessConditions : m.namelessLabels)(numbers.length, named.length > 0)}</summary>
		{m.labelNumbers(numbers.join(m.search.between))}
	</details>
{/if}{#if labels.length === 0}<span class="unknown">{m.gap.not_given}</span>{/if}
