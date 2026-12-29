<!-- No space at the end: a bracket can follow. -->
<script lang="ts">
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { putAside } from '../doubts.ts';
	import GameText from './GameText.svelte';

	/**
	 * Labels of the game in a line. Several with one name have it once, and those without a name are counted: their numbers
	 * would help nobody. On a screen of the game they are counted at its end, if others have one. `conditions`: they are what a condition asks for.
	 */
	let { labels, conditions = false, page }: { labels: LabelRef[]; conditions?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	/** How many the game has no word for. */
	const nameless = $derived(labels.filter((l) => 'label' in l && l.state === 'no_text').length);
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const isAside = !conditions && nameless > 0 && nameless < labels.length && putAside(page.m.search.namelessCategories(nameless));
	const counted = $derived(isAside || nameless > 1);
	const words = $derived(
		labels
			.filter((l) => !counted || l.state !== 'no_text' || !('label' in l))
			.map(page.labelOf)
	);
	const named = $derived(
		[...Map.groupBy(words, (w) => ('text' in w ? JSON.stringify([w.text, w.fallback]) : w)).values()].map((same) => ({
			word: same[0]!,
			count: same.length
		}))
	);
</script>

{#each named as { word, count }, i (i)}{i > 0 ? ' / ' : ''}<GameText {word} {page} />{#if count > 1}{` ${m.sameTags(count)}`}{/if}{/each}{#if counted && !isAside}{named.length > 0 ? ' / ' : ''}<span class="unknown">{(conditions ? m.namelessConditions : m.namelessLabels)(nameless, named.length > 0)}</span>{/if}{#if labels.length === 0}<span class="unknown">{m.gap.not_given}</span>{/if}
