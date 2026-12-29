<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A part of a menu. `list` and `facts` are panels in which only their content moves; `thing` stands free in the place.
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
	.foot > :global(*) {
		margin: 0;
		padding-inline: 0;
		border: 0;
		background: none;
	}
	@media (min-width: 52.01rem) {
		.list {
			grid-area: 1 / 1;
		}
		.thing {
			grid-area: 1 / 2;
		}
		.facts {
			grid-area: 1 / 3;
			/* As high as what is in it; the place stays in sight below. */
			align-self: start;
			max-height: 100%;
		}
	}
	@media (max-width: 52rem) {
		.thing {
			grid-row: 1;
		}
		.facts {
			grid-row: 2;
		}
		.list,
		.facts {
			border-radius: 1.6rem 1.6rem 0 0;
			box-shadow: 0 -0.3rem 0 var(--shadow);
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
