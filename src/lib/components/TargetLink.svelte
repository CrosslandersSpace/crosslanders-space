<script lang="ts">
	import { targetDisplay } from '../contracts/links.ts';
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	let { target, page }: { target: Target; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.locale, page.nameOf));
	const fallback = $derived(
		target.state === 'resolved' ? page.textOf(target.ref, 'name')?.fallback : null
	);
</script>

{#if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href}>{shown.name}</a>
{:else}
	{shown.name}
{/if}
{#if shown.known && fallback}<small>[{fallback}]</small>{/if}
