<script lang="ts">
	import type { LabelGap } from '../contracts/web.ts';
	import type { Word } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/**
	 * A text of the game. The interface around it can be in another language, so it states its own.
	 * `otherwise`: the words of the interface when there is no text.
	 */
	let {
		word,
		otherwise,
		page
	}: { word: Word | { gap: LabelGap['state'] } | null; otherwise?: string; page: PageContext } =
		$props();
</script>

{#if word && 'text' in word}
	<WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} />
{:else}
	{word ? page.m.gap[word.gap] : (otherwise ?? page.m.unknown)}
{/if}
