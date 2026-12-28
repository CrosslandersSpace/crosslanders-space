<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { Stop } from '../path-stops.ts';
	import WordText from './WordText.svelte';

	/** The whole path like a line on a map: every stop with its number, and where the guidance speaks of another day. */
	let { stops, hrefOf, page }: { stops: Stop[]; hrefOf: (stop: Stop) => string; page: PageContext } = $props();
	const m = $derived(page.m.talk.start);
</script>

<ol class="path">
	{#each stops as stop, i (i)}
		{const word = $derived(stop.step && page.wordOf(stop.step.ref))}
		<li>
			{#if stop.wait}<small class="day"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z" /></svg>{m.day}</small>{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
			<a href={hrefOf(stop)}><b>{i + 1}</b><span>{#if word}<WordText {word} {page} />{:else}{m.step(i + 1, stops.length)}{/if}</span></a>
		</li>
	{/each}
</ol>

<style>
	.path {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 0;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		position: relative;
		display: grid;
		align-content: end;
		justify-items: center;
		width: 8.5rem;
		margin: 0;
	}
	/* The line from stop to stop. */
	li::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		bottom: 4.55rem;
		border-block-start: 0.3rem dotted var(--line);
	}
	li:first-child::before {
		inset-inline-start: 50%;
	}
	li:last-child::before {
		inset-inline-end: 50%;
	}
	a {
		position: relative;
		display: grid;
		justify-items: center;
		grid-template-rows: 2.6rem 3.2rem;
		gap: 0.2rem;
		padding-inline: 0.3rem;
		font-weight: 700;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
	}
	b {
		display: grid;
		place-items: center;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 50%;
		color: var(--on-dark);
		background: var(--go);
	}
	a:hover b {
		color: var(--ink);
		background: var(--chosen);
	}
	span {
		font-size: 0.9rem;
		overflow: hidden;
	}
	.day {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		margin-block-end: 0.2rem;
	}
	.day svg {
		width: 1rem;
		fill: var(--go);
	}
</style>
