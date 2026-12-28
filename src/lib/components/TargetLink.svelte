<!-- Nothing follows the name, not even a space: it can stand inside a sentence. -->
<script lang="ts">
	import { targetDisplay } from '../contracts/links.ts';
	import type { LabelGap, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	let { target, current = false, page }: { target: Target | LabelGap; /** The page shows it now. */ current?: boolean; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.wordOf, page.pathOf));
</script>

{#if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href} aria-current={current ? 'true' : undefined}><WordText word={shown.word} {page} /></a>
{:else}
	<WordText word={shown.word} {page} />
{/if}{#if shown.known}<ShownIn languages={[shown.word.fallback]} {page} />{/if}
