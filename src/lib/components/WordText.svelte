<script lang="ts">
	import type { Word } from '../hints.ts';
	import { softBreaks, tileBreaks } from '../languages/breaks.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * Words of the game with the language they are in, so that a screen reader pronounces them right.
	 * Words of the interface around a name keep the language of the interface.
	 */
	let { word, narrow = false, page }: { word: Word; /** On a small tile: every long word can be divided. */ narrow?: boolean; page: PageContext } = $props();
	const language = $derived(word.fallback ?? page.locale);
	const name = $derived(word.name ?? word.text);
	const start = $derived(word.text.lastIndexOf(name));
</script>

{#if word.ours}{word.text}{:else}{word.text.slice(0, start)}<span lang={language}>{(narrow ? tileBreaks : softBreaks)(name, language)}</span>{word.text.slice(start + name.length)}{/if}
