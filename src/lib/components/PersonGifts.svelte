<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { TilePrice } from '../server/read-model/tiles.ts';
	import Digits from './Digits.svelte';
	import ShownIn from './ShownIn.svelte';
	import TileFoot from './TileFoot.svelte';
	import WordText from './WordText.svelte';

	/** Things as tiles of the size that the list of items has. Without a picture the name fills the tile. `remark`: holds for all of them, and is not in sight. `all`: a price of several things is shown whole. `numbered`: what has no name is there with its number. */
	let { things, remark, small, all = false, numbered = false, page }: { things: { target: Target; price?: TilePrice | null; /** What sets it apart from the others, in a few words below it. */ line?: string }[]; remark?: string; small: Record<string, Picture>; all?: boolean; numbered?: boolean; page: PageContext } = $props();
	const named = $derived(things.flatMap(({ target: t, price, line }) => (t.state === 'resolved' && (page.wordOf(t.ref) || (numbered && page.pathOf(t.ref))) ? [{ id: t.ref.id, word: page.wordOf(t.ref), href: page.pathOf(t.ref), picture: small[t.ref.id], price, line }] : [])));
</script>

{#if remark}<p class="raw">{remark}</p>{/if}
<ul class="results" data-look="tiles" title={remark}>
	<!-- A shop can have one thing in two offers. -->
	{#each named as { id, word, href, picture, price, line }, i (i)}
		<li class={{ bare: !picture }}>
			{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
			<a {href} data-mention="/{page.locale}/card/{id}"><span>{#if word}<WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} />{:else}{page.m.systems.numberHere(id)}{/if}</span></a>
			{#if price}<TileFoot tile={{ price, recipe: null, rarity: [], series: [], dyed: false, shops: [] }} {small} {all} {page} />{/if}
			{#if line}<p class="line"><Digits text={line} {page} /></p>{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		padding: 0;
		list-style-type: '';
	}
	.line {
		margin: 0;
		font-size: 0.75rem;
		line-height: 1.4;
		text-align: center;
	}
	.bare > a {
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 1;
		padding: 0.3rem;
		border-radius: 0.9rem;
		background: var(--button);
	}
</style>
