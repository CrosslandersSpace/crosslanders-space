<script lang="ts">
	import type { Quantity, Slot, Target } from '../contracts/web.ts';
	import { giverOf } from '../givers.ts';
	import { quantityText } from '../display.ts';
	import { isKnown } from '../item-brief.ts';
	import { holdersOf, pieceText, type Piece } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Digits from './Digits.svelte';
	import Giver from './Giver.svelte';
	import GameText from './GameText.svelte';
	import GroupOf from './GroupOf.svelte';
	import Mention from './Mention.svelte';
	import TargetLink from './TargetLink.svelte';
	import ViaLink from './ViaLink.svelte';

	/** The values of one fact, with small pictures. What is not known is no value. `more`: where the rest stands. */
	let { pieces, small, more, page }: { pieces: Piece[]; small: Record<string, Picture>; more: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const smallOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'item' ? small[target.ref.id] : undefined);
	const amountOf = (quantity: Quantity) => (quantity.state === 'given' ? String(quantity.value) : '');
	/** Found while the part is made. */
	// svelte-ignore state_referenced_locally
	const people = new Map(pieces.flatMap((p) => (p.kind === 'offer' ? [[p.offer.via, giverOf(p.offer.via)] as const] : [])));
	const whoOf = (via: Target) => people.get(via) ?? null;
	const shown = $derived(pieces.filter((p) => p.kind !== 'open' && (p.kind !== 'offer' || isKnown(p.offer))));
</script>

<!-- `more`: all parts of a price are needed. The plus stays with what it adds. -->
{#snippet slot(s: Slot, more: boolean)}
	<span class="thing">{#if more}<span class="joint">+</span>{/if}{#if s.kind === 'target'}<Mention target={s.target} picture={smallOf(s.target)} amount={amountOf(s.quantity)} {page} />{:else}<GroupOf slot={s} {small} amount={amountOf(s.quantity)} {page} />{/if}</span>
{/snippet}
{#each shown as p, i (i)}
	<!-- Of two offers one is enough. -->
	{#if i > 0 && p.kind === 'offer' && shown[i - 1]!.kind === 'offer'}<span class="joint">{m.screen.or}</span>{/if}
	{#if p.kind === 'offer'}
		<span class="offer">
			<!-- All of them stand in the tab. -->
			{#each holdersOf(p.offer).slice(0, 1) as { kind, target }, h (h)}<span>{m.item.holder[kind]}: <TargetLink {target} {page} />{holdersOf(p.offer).length > 1 ? ` ${m.screen.andOthers}` : ''}</span>{/each}
			{#if whoOf(p.offer.via)}<Giver who={whoOf(p.offer.via)!.who} face={whoOf(p.offer.via)!.face} sells={whoOf(p.offer.via)!.sells} {page} />{/if}
			<!-- The recipe has the name of the thing itself: what it takes says more. -->
			{#if p.offer.via.state === 'resolved' && !whoOf(p.offer.via)?.sells && !(p.offer.via.ref.type === 'recipe' && p.offer.costs?.length)}<span><ViaLink via={p.offer.via} level={p.offer.level} {page} /></span>{/if}
			{#if p.offer.gives}<span>{m.item.forRecipe}:</span>{/if}
			{#if p.offer.level !== null}<span>{m.level} {p.offer.level}</span>{/if}
			{#each p.offer.costs ?? [] as s, j (j)}{@render slot(s, j > 0)}{/each}
			<!-- What one gets for it comes after what one gives. -->
			{#if p.offer.quantity.state === 'given' && p.offer.quantity.value !== 1}<span>{#if p.offer.costs?.length}<span class="joint" aria-hidden="true">→ </span><span class="raw">{m.item.gets(String(p.offer.quantity.value))}</span><b aria-hidden="true"><Digits text={String(p.offer.quantity.value)} {page} /></b>{:else}<Digits text={quantityText(p.offer.quantity, m)} {page} />{/if}</span>{/if}
		</span>
	{:else if p.kind === 'slot'}{@render slot(p.slot, shown[i - 1]?.kind === 'slot')}
	{:else if p.kind === 'thing'}
		<span class="thing">{#if p.preference}{m.preference[p.preference]}: {/if}<Mention target={p.target} picture={smallOf(p.target)} amount={p.quantity ? amountOf(p.quantity) : ''} {page} /></span>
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
	.joint {
		align-self: center;
		font-weight: 700;
		color: var(--quiet);
	}
	/* As high as a finger. */
	span > :global(a:not([data-mention])) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
</style>
