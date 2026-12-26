<script lang="ts">
	import type { Hint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';

	/** A text with gaps. The gaps stay visible, and the page says that this is no finished text. */
	let { template, page }: { template: Hint; page: PageContext } = $props();
	const fallback = $derived(template.parts.map((p) => ('text' in p ? p.fallback : null)).find((f) => f !== null));
</script>

<!-- The parts stay on one line: a space between them would change the text. -->
<p class="template" lang={fallback ?? page.locale}>
	{#each template.parts as part, i (i)}{#if 'text' in part}{part.text}{:else}<span class="unknown"
				>[{page.m.systems.gap}]</span
			>{/if}{/each}
	{#if fallback}<small>[{fallback}]</small>{/if}
</p>
<p class="note">{page.m.systems.template}</p>
