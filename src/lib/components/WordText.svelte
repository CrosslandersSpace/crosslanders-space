<script lang="ts">
	import type { Word } from '../hints.ts';
	import { softBreaks } from '../languages/breaks.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * Words of the game with the language they are in, so that a screen reader pronounces them right.
	 * Words of the interface around a name keep the language of the interface.
	 */
	let { word, page }: { word: Word; page: PageContext } = $props();
	const name = $derived(word.name ?? word.text);
	const start = $derived(word.text.lastIndexOf(name));
</script>

{#if word.ours}{word.text}{:else}{word.text.slice(0, start)}<span lang={word.fallback ?? page.locale}>{softBreaks(name, word.fallback ?? page.locale)}</span>{word.text.slice(start + name.length)}{/if}
