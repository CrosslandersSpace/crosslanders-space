<script lang="ts">
	import type { EntityRef, TextField, TextRow } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';
	import TemplateText from './TemplateText.svelte';

	/** A text that the game files name. `named` false: they name none. */
	let {
		of,
		field,
		part = null,
		named = true,
		page
	}: { of: EntityRef; field: TextField; part?: TextRow['part']; named?: boolean; page: PageContext } = $props();
	const text = $derived(page.textOf(of, field, part));
	const template = $derived(page.templateOf(of, field, part));
</script>

<!-- A finished text in the language of the reader, or failing that whichever exists. -->
{#if text && (!text.fallback || !template)}
	<p><GameText word={text} {page} /></p>
{:else if template}
	<TemplateText {template} {page} />
{:else}
	<p class="unknown">{named ? page.m.guidance.noText : page.m.gap.not_given}</p>
{/if}
