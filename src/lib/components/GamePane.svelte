<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A part of a menu. In `list` and `facts` only their content moves; `thing` is the top of the card whose rest is `facts`.
	 * `key`: what it shows. The script keeps a pane whose key stays the same. `foot`: stays below what moves.
	 */
	let { name, key, label, foot, children }: { name: 'list' | 'thing' | 'facts'; key: string; label: string; foot?: Snippet; children: Snippet } = $props();
</script>

<section class={['pane', name]} data-pane={name} data-key={key} aria-label={label}>
	{#if name === 'thing'}{@render children()}{:else}
		<div class="moves" data-moves>{@render children()}</div>
		{#if foot}<div class="foot">{@render foot()}</div>{/if}
	{/if}
</section>

<style>
	/* One card with what is below it. */
	.thing {
		overflow: hidden;
		border-radius: 1.6rem 1.6rem 0 0;
		background: var(--stage);
		box-shadow: 0 -0.15rem 0.6rem var(--shadow);
	}
	.pane {
		min-width: 0;
		min-height: 0;
	}
	.list,
	.facts {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.moves {
		/* What only a screen reader has stays in here too, and makes no page longer. */
		position: relative;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 0.75rem 1rem 1rem;
	}
	/* What opens in it gets no more than half. */
	.foot {
		flex: none;
		max-height: 60%;
		overflow-y: auto;
		padding: 0 1rem;
		border-block-start: 1px solid var(--line);
	}
	:global([data-dyeing]) .facts > .moves {
		display: none;
	}
	:global([data-dyeing]) .facts > .foot {
		max-height: none;
	}
	/* The price and the reader's own marks share a line, until the marks are opened. */
	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.5rem;
	}
	/* What it is for has not come yet. */
	.foot:not(:has(> :global(:not([hidden], template)))) {
		display: none;
	}
	.foot:has(:global(details[open])) {
		flex-wrap: wrap;
	}
	.foot > :global(details) {
		flex: none;
	}
	.foot > :global(:only-child),
	.foot > :global(:has(details[open])),
	.foot > :global(details[open]) {
		flex-basis: 100%;
	}
	.foot > :global(*) {
		margin: 0;
		padding-inline: 0;
		border: 0;
		background: none;
	}
	@media (min-width: 52.01rem) {
		.list {
			grid-area: 1 / 1 / span 2;
		}
		.thing {
			grid-area: 1 / 2;
		}
		.facts {
			grid-area: 2 / 2;
			border-start-start-radius: 0;
			border-start-end-radius: 0;
		}
	}
	@media (max-width: 52rem) {
		.list {
			grid-area: 1 / 1 / -1;
			border-radius: 1.6rem 1.6rem 0 0;
			box-shadow: 0 -0.3rem 0 var(--shadow);
		}
		.thing {
			grid-area: 2 / 1;
			z-index: 1;
		}
		.facts {
			grid-area: 3 / 1;
			z-index: 1;
			border-radius: 0;
			box-shadow: none;
		}
	}
	@media (max-height: 26rem) {
		.list,
		.facts {
			overflow: visible;
		}
	}
	@media print {
		.list,
		.moves {
			overflow: visible;
		}
	}
</style>
