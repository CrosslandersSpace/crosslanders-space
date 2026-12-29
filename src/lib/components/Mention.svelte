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
	 */
	let { target, amount = '', picture, page }: { target: Target; amount?: string; picture?: Picture | undefined; page: PageContext } = $props();
	const item = $derived(target.state === 'resolved' && target.ref.type === 'item' ? target.ref : null);
	const word = $derived(item && page.wordOf(item));
	const href = $derived(item && page.pathOf(item));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
{#if item && word && href}
	<a class={['mention', { pictured: picture }]} {href} data-mention="/{page.locale}/card/{item.id}">
		{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}
		<span class="name"><WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} /></span>
		{#if amount}<b><Digits text={amount} {page} /></b>{/if}
	</a>
{:else}
	<span class="plain"><TargetLink {target} {page} />{#if amount} <b><Digits text={amount} {page} /></b>{/if}</span>
{/if}

<style>
	.mention {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	.pictured {
		padding-inline: 0.25rem;
		border-radius: 0.9rem;
		text-decoration: none;
		color: var(--ink);
	}
	.pictured:is(:hover, :focus-visible) {
		background: var(--button);
	}
	img {
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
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
		clip-path: inset(50%);
	}
	.plain > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	:global([data-small-card]) {
		width: min(24rem, 100% - 1.5rem);
		max-height: min(26rem, 80svh);
		margin: 0;
		padding: 0.75rem;
		border: 0;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.4rem 1.2rem var(--shadow), 0 0 0 2px var(--ink);
	}
	@media (max-width: 52rem) {
		:global([data-small-card]) {
			inset: auto 0.75rem 0.75rem;
			margin: 0 auto;
		}
	}
</style>
