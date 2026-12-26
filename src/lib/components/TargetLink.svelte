<script lang="ts">
	import { targetDisplay } from '../contracts/links.ts';
	import type { LabelGap, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	let { target, page }: { target: Target | LabelGap; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.nameOf, page.pathOf));
	const word = $derived(target.state === 'resolved' ? page.wordOf(target.ref) : null);
	const fallback = $derived(word?.fallback);
	/** The name of a recipe is partly a word of the interface. */
	const lang = $derived(
		target.state === 'resolved' && target.ref.type !== 'recipe' && !word?.ours ? (fallback ?? page.locale) : undefined
	);
</script>

{#if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href} {lang}>{shown.name}</a>
{:else}
	<span {lang}>{shown.name}</span>
{/if}
{#if shown.known && fallback}<small>[{fallback}]</small>{/if}
