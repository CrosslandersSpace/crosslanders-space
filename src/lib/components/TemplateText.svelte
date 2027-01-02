<script lang="ts">
	import type { Hint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ShownIn from './ShownIn.svelte';

	/** A text with gaps. What nobody can fill stays visible as a gap, and the page says once what that is. */
	let { template, page }: { template: Hint; page: PageContext } = $props();
</script>

<!-- The parts stay on one line: a space between them would change the text. Each has its own language. -->
<p class="template">
	{#each template.parts as part, i (i)}{#if 'text' in part}<span class={{ inferred: part.inferred }} lang={part.fallback ?? page.locale}>{part.text}</span
			>{:else}<span class="unknown"
				>[{page.m.systems.gap}]</span
			>{/if}{/each}
	<ShownIn languages={template.parts.map((p) => ('text' in p ? p.fallback : null))} {page} />
</p>
<!-- In words too, not only by the line under it. -->
{#if template.parts.some((p) => 'text' in p && p.inferred)}<Aside words={page.m.systems.filledMark} />{/if}
