<script lang="ts">
	import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';

	/** Says that a text is not in the language of the reader, and in which one it is. Nothing if it is. */
	let { languages, page }: { languages: (Locale | null)[]; page: PageContext } = $props();
	const others = $derived([...new Set(languages)].filter((l) => l !== null));
</script>

{#if others.length > 0}<small>&nbsp;[<span class="raw">{page.m.shownIn}&nbsp;</span>{#each others as l, i (l)}{i > 0 ? ', ' : ''}<span lang={l}>{LOCALE_NAMES[l]}</span>{/each}]</small>{/if}
