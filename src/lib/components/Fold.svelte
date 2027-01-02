<script lang="ts">
	import type { Snippet } from 'svelte';
	import { isFlat, namePart } from '../doubts.ts';

	/**
	 * A part of a long page behind its title. `id`: of the title. Its body has one too, `<id>-all`: a link to that opens
	 * the part, because browsers open what a link leads into. So does the search of the browser.
	 */
	let { id, title, open = false, children }: { id?: string; title: string; open?: boolean; children: Snippet } = $props();
	namePart(() => title);
	/** On a screen of the game a tab is what opens, so its parts are open. */
	const flat = isFlat();
</script>

{#if flat}
	<section class="flat">
		<h2 {id}>{title}</h2>
		<div id={id && `${id}-all`}>{@render children()}</div>
	</section>
{:else}
	<details class="fold" {open}>
		<summary><h2 {id}>{title}</h2></summary>
		<div id={id && `${id}-all`}>{@render children()}</div>
	</details>
{/if}

<style>
	.fold {
		border-block-start: 1px solid var(--line);
	}
	.flat h2 {
		display: block;
		margin-block: 0.9rem 0.25rem;
		font-size: 1.05rem;
	}
	.flat div {
		padding: 0;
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
