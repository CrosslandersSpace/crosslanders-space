<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Digits from './Digits.svelte';
	import ShownIn from './ShownIn.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/**
	 * A thing beside the one that a screen is about: its picture and how many. The name comes with the mouse or the focus, and
	 * the script opens a small card with the ways to it. Without a picture the name stands there in words; without a script it is a link.
	 * `to`: where it leads instead, on the same screen; then it opens no card. `current`: it is what the screen shows.
	 * `inline`: inside a sentence, where the name is one of its words and the picture stands small before it.
	 */
	let { target, amount = '', picture, inline = false, to, current = false, page }: { target: Target; amount?: string; picture?: Picture | undefined; inline?: boolean; to?: string; current?: boolean; page: PageContext } = $props();
	const item = $derived(target.state === 'resolved' && target.ref.type === 'item' ? target.ref : null);
	const word = $derived(item && page.wordOf(item));
	const href = $derived(item && page.pathOf(item));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
{#if item && word && href && inline}
	<a class="inline" {href} data-mention="/{page.locale}/card/{item.id}">{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}<WordText {word} {page} /></a><ShownIn languages={[word.fallback]} {page} />
{:else if item && word && href}
	<a class={['mention', { pictured: picture }]} href={to ?? href} data-mention={to ? undefined : `/${page.locale}/card/${item.id}`} aria-current={current ? 'page' : undefined}>
		{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}
		<span class="name" data-bubble><WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} /></span>
		{#if amount}<b><Digits text={amount} {page} /></b>{/if}
	</a>
{:else}
	<span class="plain"><TargetLink {target} {page} />{#if amount}<b><Digits text={amount} {page} /></b>{/if}</span>
{/if}

<style>
	/* Without a picture it is a word that can be pressed, not a line of text. */
	.mention {
		position: relative;
		padding-inline: 0.5rem;
		border-radius: 0.9rem;
		text-decoration: none;
		color: var(--ink);
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	.pictured {
		padding-inline: 0.25rem;
	}
	.mention:not(.pictured) {
		background: var(--button);
	}
	.mention:is(:hover, :focus-visible, [aria-current]) {
		background: var(--chosen);
	}
	img {
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
	}
	.inline img {
		display: inline-block;
		width: 1.5em;
		height: 1.5em;
		margin-inline-end: 0.15em;
		vertical-align: -0.4em;
	}
	/* Read out always, seen on hover and focus. */
	.pictured .name {
		position: absolute;
		z-index: 3;
		inset: auto auto calc(100% + 0.15rem) 0;
		width: max-content;
		max-width: 14rem;
		padding: 0.25rem 0.7rem;
		border-radius: 0.9rem;
		font-size: 0.8125rem;
		line-height: 1.35;
		color: var(--on-dark);
		background: var(--ink);
		pointer-events: none;
	}
	.pictured:not(:hover, :focus-visible) .name {
		/* As small as the picture: what is out of sight must not make the part around it wider. */
		inset: 0;
		margin: 0 !important;
		width: auto;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.plain {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.plain > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	/* A number is one thing. */
	b {
		flex: none;
		white-space: nowrap;
	}
</style>
