<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { CLASSIFICATION_KINDS } from '../contracts/web.ts';

	/** The groups of a field for a category. The script fills them from the names file. */
	let { page }: { page: PageContext } = $props();
</script>

{#each CLASSIFICATION_KINDS as kind (kind)}<optgroup label={page.m.search.kinds[kind]} data-kind={kind} hidden></optgroup>{/each}
