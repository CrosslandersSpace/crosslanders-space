<script lang="ts">
	import type { EntityRef, HintArg, TextField, TextRow } from '../contracts/web.ts';
	import { shownTemplate } from '../gaps.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';
	import TemplateText from './TemplateText.svelte';

	/** A text that the game files name. `named` false: they name none. `args`: what fills its gaps. */
	let {
		of,
		field,
		part = null,
		named = true,
		args = null,
		page
	}: { of: EntityRef; field: TextField; part?: TextRow['part']; named?: boolean; args?: HintArg[] | null; page: PageContext } = $props();
	const text = $derived(page.textOf(of, field, part));
	const template = $derived(shownTemplate(page, of, field, part, args));
</script>

<!-- What a gap means is said once for the whole page: see `hasGaps`. -->
{#if template}
	<TemplateText {template} {page} />
{:else if text}
	<p><GameText word={text} {page} /></p>
{:else}
	<p class="unknown">{named ? page.m.guidance.noText : page.m.gap.not_given}</p>
{/if}
