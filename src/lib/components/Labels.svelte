<script lang="ts">
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';

	let { labels, page }: { labels: LabelRef[]; page: PageContext } = $props();
</script>

{#each labels as l, i (i)}{i > 0 ? ' / ' : ''}<GameText word={page.labelOf(l)} {page} />{:else}<span class="unknown"
		>{page.m.gap.not_given}</span
	>{/each}
