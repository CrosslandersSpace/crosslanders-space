<script lang="ts">
	import type { PageContext } from '../page-context.ts';

	/** Ways to the parts of a long page. `parts`: the ID of the heading, its words, and whether it is there. */
	let { parts, page }: { parts: (readonly [id: string, title: string, there: boolean])[]; page: PageContext } = $props();
	const shown = $derived(parts.filter(([, , there]) => there));
</script>

{#if shown.length > 1}
	<nav aria-label={page.m.item.parts}>
		<ul class="tags">
			{#each shown as [id, title] (id)}<li><a href="#{id}">{title}</a></li>{/each}
		</ul>
	</nav>
{/if}
