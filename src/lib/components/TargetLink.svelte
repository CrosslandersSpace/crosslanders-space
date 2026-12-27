<!-- Nothing follows the name, not even a space: it can stand inside a sentence. -->
<script lang="ts">
	import { targetDisplay } from '../contracts/links.ts';
	import type { LabelGap, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import WordText from './WordText.svelte';

	let { target, page }: { target: Target | LabelGap; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.nameOf, page.pathOf));
	const word = $derived(target.state === 'resolved' ? page.wordOf(target.ref) : null);
</script>

{#if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href}>{#if word}<WordText {word} {page} />{:else}{shown.name}{/if}</a>
{:else}
	{#if word}<WordText {word} {page} />{:else}{shown.name}{/if}
{/if}{#if shown.known && word?.fallback}<small>&nbsp;[{word.fallback}]</small>{/if}
