<script lang="ts">
	import type { Slot, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { TilePrice } from '../server/read-model/tiles.ts';
	import { quantityText } from '../display.ts';
	import Digits from './Digits.svelte';
	import GroupOf from './GroupOf.svelte';
	import Mention from './Mention.svelte';
	import ShownIn from './ShownIn.svelte';
	import TileFoot from './TileFoot.svelte';
	import WordText from './WordText.svelte';

	/** Things as tiles of the size that the list of items has. Without a picture the name fills the tile. `remark`: holds for all of them, and is not in sight. `all`: a price of several things is shown whole. `numbered`: what has no name is there with its number. */
	let { things, remark, small, all = false, numbered = false, page }: { things: { target: Target; price?: TilePrice | null; /** What is asked for, if some of it is any of a group. */ pay?: Slot[]; /** What sets it apart from the others, in a few words below it. */ line?: string }[]; remark?: string; small: Record<string, Picture>; all?: boolean; numbered?: boolean; page: PageContext } = $props();
	/** What is asked for on a tile. The rest is a number: the thing itself says all. */
	const MOST = 4;
	const named = $derived(things.flatMap(({ target: t, price, pay, line }) => (t.state === 'resolved' && (page.wordOf(t.ref) || (numbered && page.pathOf(t.ref))) ? [{ id: t.ref.id, word: page.wordOf(t.ref), href: page.pathOf(t.ref), picture: small[t.ref.id], price, pay, line }] : [])));
</script>

{#if remark}<p class="raw">{remark}</p>{/if}
<ul class="results" data-look="tiles" title={remark}>
	<!-- A shop can have one thing in two offers. -->
	{#each named as { id, word, href, picture, price, pay, line }, i (i)}
		<li class={{ bare: !picture }}>
			{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
			<a {href} data-mention="/{page.locale}/card/{id}"><span>{#if word}<WordText {word} narrow {page} /><ShownIn languages={[word.fallback]} {page} />{:else}{page.m.systems.numberHere(id)}{/if}</span></a>
			{#if price}<TileFoot tile={{ price, recipe: null, rarity: [], series: [], dyed: false, shops: [] }} {small} {all} {page} />{/if}
			{#if pay}<div class="pay">{#each pay.slice(0, pay.length > MOST ? MOST - 1 : MOST) as slot, j (j)}{#if slot.kind === 'target'}<Mention target={slot.target} picture={slot.target.state === 'resolved' ? small[slot.target.ref.id] : undefined} amount={quantityText(slot.quantity, page.m)} {page} />{:else}<GroupOf {slot} {small} amount={quantityText(slot.quantity, page.m)} {page} />{/if}{/each}{#if pay.length > MOST}<span>+{pay.length - MOST + 1}</span>{/if}</div>{/if}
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
	.pay {
		display: grid;
		gap: 0.2rem;
		margin-block-start: 0.2rem;
		font-size: 0.75rem;
		line-height: 1.25;
	}
	/* The picture and how many on one line, what it is below. */
	.pay :global(summary) {
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 0.3rem;
		width: 100%;
		padding: 0.15rem 0.4rem;
		border-radius: 0.9rem;
	}
	/* The rule for the pictures of the things themselves is wider. */
	.pay :global(summary .words:not(.quiet)) {
		order: 1;
		width: 100%;
		text-align: center;
	}
	.pay.pay :global(img) {
		width: 1.6rem;
		height: 1.6rem;
	}
	/* Twice, because the rule for all tiles is as strong as once. */
	.bare.bare > a {
		display: grid;
		box-sizing: border-box;
		max-height: none;
		margin: 0;
		place-items: center;
		width: 100%;
		aspect-ratio: 1;
		padding: 0.3rem;
		border-radius: 0.9rem;
		background: var(--button);
	}
</style>
