<!-- Nothing follows the name, not even a space: it can stand inside a sentence. -->
<script lang="ts">
	import { breaksOf } from '../breaks.ts';
	import { languageOf } from '../hints.ts';
	import { targetDisplay } from '../contracts/links.ts';
	import type { LabelGap, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	let { target, current = false, narrow = false, card = false, page }: { target: Target | LabelGap; /** The page shows it now. */ current?: boolean; /** On a small tile: where a long word may end. */ narrow?: boolean; /** Of an item: the script opens its small card, on the same screen. */ card?: boolean; page: PageContext } = $props();
	const shown = $derived(targetDisplay(target, page.wordOf, page.pathOf));
</script>

{#if !shown.known}
	<span class="unknown">{page.m.gap[shown.state]}</span>
{:else if shown.href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a href={shown.href} aria-current={current ? 'true' : undefined} title={narrow ? shown.word.text : undefined} data-mention={card && target.state === 'resolved' ? `/${page.locale}/card/${target.ref.id}` : undefined}>{#if narrow && breaksOf(shown.word.text).length > 1}<span lang={languageOf(shown.word, page.locale)}>{#each breaksOf(shown.word.text) as piece, i (i)}{#if i > 0}<wbr />{/if}{piece}{/each}</span>{:else}<WordText word={shown.word} {narrow} {page} />{/if}</a>
{:else}
	<WordText word={shown.word} {page} />
{/if}{#if shown.known}<ShownIn languages={[shown.word.fallback]} {page} />{/if}
