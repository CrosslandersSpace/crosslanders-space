<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A part of a long page behind its title. `id`: of the title. Its body has one too, `<id>-all`: a link to that opens
	 * the part, because browsers open what a link leads into. So does the search of the browser.
	 */
	let { id, title, open = false, children }: { id?: string; title: string; open?: boolean; children: Snippet } = $props();
</script>

<details class="fold" {open}>
	<summary><h2 {id}>{title}</h2></summary>
	<div id={id && `${id}-all`}>{@render children()}</div>
</details>

<style>
	.fold {
		border-block-start: 1px solid var(--line);
	}
	summary {
		padding-block: 0.75rem;
	}
	h2 {
		display: inline;
		font-size: 1.1rem;
	}
	div {
		padding-block-end: 1rem;
	}
</style>
