<script lang="ts">
	import type { Slot, Target } from '../contracts/web.ts';
	import { conditionWords, onlyMatch, quantityText, slotText } from '../display.ts';
	import { isKnown } from '../item-brief.ts';
	import { holdersOf, pieceText, type Piece } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The values of one fact, with small pictures. What is not known is no value. `more`: where the rest stands. */
	let { pieces, small, more, page }: { pieces: Piece[]; small: Record<string, Picture>; more: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const smallOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'item' ? small[target.ref.id] : undefined);
	const shown = $derived(pieces.filter((p) => p.kind !== 'open' && (p.kind !== 'offer' || isKnown(p.offer))));
</script>

{#snippet mini(target: Target)}{@render drawn(smallOf(target))}{/snippet}
{#snippet drawn(one: Picture | undefined)}{#if one}<img class="mini" src={one.path} width={one.width} height={one.height} alt="" />{/if}{/snippet}
<!-- `more`: all parts of a price are needed. The sign stays with what it adds. -->
{#snippet slot(s: Slot, more: boolean)}
	<span class="thing">{#if more}<span class="sign">+</span>{/if}{#if s.kind === 'target'}{@render mini(s.target)}<TargetLink target={s.target} {page} />{:else}{#if onlyMatch(s)}{@render mini(onlyMatch(s)!)}{/if}{conditionWords(s, page) ?? slotText(s, m)}{/if}{#if s.quantity.state === 'given'} <b><Digits text={quantityText(s.quantity, m)} {page} /></b>{/if}</span>
{/snippet}
{#each shown as p, i (i)}
	<!-- Of two offers one is enough. -->
	{#if i > 0 && p.kind === 'offer' && shown[i - 1]!.kind === 'offer'}<span class="sign">{m.screen.or}</span>{/if}
	{#if p.kind === 'offer'}
		<span class="offer">
			{#each holdersOf(p.offer) as { kind, target }, h (h)}<span>{m.item.holder[kind]}: <TargetLink {target} {page} /></span>{/each}
			<!-- The recipe has the name of the thing itself: what it takes says more. -->
			{#if p.offer.via.state === 'resolved' && !(p.offer.via.ref.type === 'recipe' && p.offer.costs?.length)}<span><TargetLink target={p.offer.via} {page} /></span>{/if}
			{#if p.offer.gives}<span>{m.item.forRecipe}:</span>{/if}
			{#if p.offer.level !== null}<span>{m.level} {p.offer.level}</span>{/if}
			{#if p.offer.quantity.state === 'given' && p.offer.quantity.value !== 1}<span><Digits text={quantityText(p.offer.quantity, m)} {page} /></span>{/if}
			{#each p.offer.costs ?? [] as s, j (j)}{@render slot(s, j > 0)}{/each}
		</span>
	{:else if p.kind === 'slot'}{@render slot(p.slot, shown[i - 1]?.kind === 'slot')}
	{:else if p.kind === 'thing'}
		<span class="thing">{#if p.preference}{m.preference[p.preference]}: {/if}{@render mini(p.target)}<TargetLink target={p.target} {page} />{#if p.quantity?.state === 'given'} <b><Digits text={quantityText(p.quantity, m)} {page} /></b>{/if}</span>
	{:else if p.kind === 'label'}<span><GameText word={page.labelOf(p.label)} {page} /></span>
	{:else if p.kind === 'more'}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a part of the same page -->
		<span><a class="more" href={more}>{pieceText(p, page)}</a></span>
	{:else if p.kind === 'dyed'}<span>{m.screen.dyeable}</span>
	{:else}<span><Digits text={pieceText(p, page)} {page} /></span>{/if}
{/each}

<style>
	.offer {
		display: contents;
	}
	.thing {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0 0.3rem;
	}
	.sign {
		align-self: center;
		font-weight: 700;
		color: var(--quiet);
	}
	.mini {
		width: 2rem;
		height: 2rem;
		object-fit: contain;
	}
	/* As high as a finger. */
	span > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
</style>
