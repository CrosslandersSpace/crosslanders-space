<script lang="ts">
	import compare from '../../client/compare.ts?worker&url';
	import type { PageContext } from '../page-context.ts';

	/** Below the list: how many things are laid aside, and the way to see them beside each other. The script shows it. `list`: the address of the list. */
	let { list, page }: { list: string; page: PageContext } = $props();
	const m = $derived(page.m.compare);
</script>

<svelte:head><script type="module" src={compare}></script></svelte:head>
<div class="aside" data-compare-bar data-list={list} data-full={m.full} data-one={m.one} hidden>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
	<a href={list} data-compare-go data-words={m.go('{n}')} hidden>{m.title}</a>
	<p role="status"></p>
	<button type="button" data-compare-clear aria-label={m.clear} title={m.clear}><span aria-hidden="true">×</span></button>
</div>

<style>
	.aside:not([hidden]) {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding-block: 0.35rem;
	}
	a:not([hidden]) {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 1.2rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--on-dark);
		background: var(--go);
	}
	a:hover {
		color: var(--ink);
		background: var(--chosen);
	}
	p {
		flex: 1;
		margin: 0;
		font-size: 0.875rem;
	}
	button {
		width: 2.75rem;
		height: 2.75rem;
		border: 0;
		border-radius: 50%;
		font-size: 1.3rem;
		line-height: 1;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
</style>
