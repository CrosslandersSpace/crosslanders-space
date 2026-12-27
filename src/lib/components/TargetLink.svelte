<!-- Nothing follows the name, not even a space: it can stand inside a sentence. -->
<script lang="ts">
	import { targetDisplay } from '../contracts/links.ts';
	import type { LabelGap, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import WordText from './WordText.svelte';

	let { target, page }: { target: Target | LabelGap; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.nameOf, page.pathOf));
	/** A thing without a name in any language still has its page, and a number to tell it by. */
	const nameless = $derived(!shown.known && target.state === 'resolved' ? target.ref : null);
	const word = $derived(target.state === 'resolved' ? page.wordOf(target.ref) : null);
</script>

{#if nameless && page.pathOf(nameless)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={page.pathOf(nameless)}>{page.m.gap.no_text} {page.m.systems.numberHere(nameless.id)}</a>
{:else if nameless}
	<span class="unknown">{page.m.gap.no_text} {page.m.systems.numberHere(nameless.id)}</span>
{:else if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href}>{#if word}<WordText {word} {page} />{:else}{shown.name}{/if}</a>
{:else}
	{#if word}<WordText {word} {page} />{:else}{shown.name}{/if}
{/if}{#if shown.known && word?.fallback}<small>&nbsp;[{word.fallback}]</small>{/if}
