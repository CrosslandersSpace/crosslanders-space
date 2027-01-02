<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';

	/** The head of a small card. Its buttons are for the script: without it there is nothing to close. */
	let { page, picture = null, children }: { page: PageContext; /** Of the thing itself. */ picture?: Picture | null; children: Snippet } = $props();
	const s = $derived(page.m.screen);
</script>

<div class="bar">
	<button type="button" data-card-back hidden aria-label={s.cardBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 4.500 7 12l7.500 7.500 1.900-1.900L10.800 12l5.600-5.600z" /></svg></button>
	{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}
	<div class="name" data-card-name tabindex="-1">{@render children()}</div>
	<button type="button" data-card-close hidden aria-label={s.cardClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.300 4.500 5.700 5.700 5.700-5.700 1.800 1.800-5.700 5.700 5.700 5.700-1.800 1.800-5.700-5.700-5.700 5.700-1.800-1.800 5.700-5.700-5.700-5.700z" /></svg></button>
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		width: 100%;
	}
	img {
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		object-fit: contain;
	}
	.name {
		flex: 1;
		min-width: 0;
		font-size: 1.0625rem;
		font-weight: 700;
		line-height: 1.3;
		outline: 0;
		word-break: auto-phrase;
	}
	.name > :global(*) {
		margin: 0;
		font: inherit;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
	button[hidden] {
		display: none;
	}
	svg {
		width: 1.3rem;
		fill: currentColor;
	}
</style>
