<script lang="ts">
	import type { Snippet } from 'svelte';
	import starter from '../../client/tabs.ts?worker&url';

	/** Tabs with a sign and a word. They are links to their parts, so they work without a script and each has an address: `#tab-<id>`. */
	let { label, tabs }: { label: string; tabs: { id: string; word: string; sign: Snippet; body: Snippet }[] } = $props();
</script>

<svelte:head><script type="module" src={starter}></script></svelte:head>
<div class="tabs" data-tabs>
	<nav aria-label={label}>
		{#each tabs as { id, word, sign } (id)}<a href="#tab-{id}" data-tab={id}><span class="sign" aria-hidden="true">{@render sign()}</span>{word}</a>{/each}
	</nav>
	{#each tabs as { id, word, body } (id)}
		<section id="tab-{id}" data-tab-body={id} aria-label={word}>{@render body()}</section>
	{/each}
</div>

<style>
	nav {
		position: sticky;
		z-index: 1;
		top: -0.75rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-block: 0.75rem 0.5rem;
		padding-block: 0.35rem;
		background: var(--paper);
	}
	/* They share the width, so they wait until all of them are there and what they open follows, but not long. */
	nav:not(:has(+ section)) {
		animation: waits 0.8s;
	}
	@keyframes waits {
		from,
		to {
			visibility: hidden;
		}
	}
	nav a {
		flex: 1 1 2.75rem;
		min-width: 2.75rem;
		flex-direction: column;
		justify-content: center;
		gap: 0;
		min-height: 3.4rem;
		padding: 0.3rem 0.2rem;
		border-radius: 1rem;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	nav a:hover {
		background: var(--chosen);
	}
	.sign :global(svg) {
		display: block;
		width: 1.5rem;
		height: 1.5rem;
		fill: currentColor;
	}
	section {
		scroll-margin-top: 5rem;
	}
	/* The first is open until another one, or something in it, is asked for. The script says itself which one is open. */
	.tabs:not([data-live]) > section:not(:target, :has(:target)),
	.tabs:global([data-live]) > section:not(:global([data-now])) {
		display: none;
	}
	.tabs:not([data-live], :has(> section:is(:target, :has(:target)))) > section:first-of-type {
		display: block;
	}
	.tabs:not([data-live], :has(> section:is(:target, :has(:target)))) > nav > a:first-child,
	nav a:global([aria-selected='true']) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	@media print {
		.tabs > section {
			display: block !important;
		}
	}
</style>
