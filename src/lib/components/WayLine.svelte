<script lang="ts">
	import type { ItemKind, Slot, Target } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import { giverOf } from '../givers.ts';
	import { holdersOf, pieceText, type Piece } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Digits from './Digits.svelte';
	import Giver from './Giver.svelte';
	import GroupOf from './GroupOf.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import Mention from './Mention.svelte';
	import Pieces from './Pieces.svelte';
	import TargetLink from './TargetLink.svelte';
	import ViaLink from './ViaLink.svelte';

	/** One way on a small card, in one line: from whom or where, what one gives, at the end what one gets, and how many more there are. `own`: the sign of the thing itself. */
	let { pieces, small, more, own, page }: { pieces: Piece[]; small: Record<string, Picture>; more: string; own: { picture: Picture | null; kind: ItemKind }; page: PageContext } = $props();
	const m = $derived(page.m);
	// Pages are made once, on the server. Whom a way comes from is found while the part is made.
	// svelte-ignore state_referenced_locally
	const offers = pieces.flatMap((p) => (p.kind === 'offer' ? [{ ...p.offer, from: giverOf(p.offer.via), holders: holdersOf(p.offer) }] : []));
	const rest = $derived(pieces.find((p) => p.kind === 'more'));
	const pictureOf = (target: Target) => (target.state === 'resolved' && target.ref.type === 'item' ? small[target.ref.id] : undefined);
	const amountOf = ({ quantity }: Slot) => (quantity.state === 'given' ? String(quantity.value) : '');
</script>

{#snippet others()}{#if rest?.kind === 'more'}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a page of this site -->
	<a class="more" href={more} aria-label={pieceText(rest, page)} title={pieceText(rest, page)}>+{rest.count}</a>
{/if}{/snippet}
{#snippet sign()}{#if own.picture}<img src={own.picture.path} width={own.picture.width} height={own.picture.height} alt="" />{:else}<span class="icon"><ItemIcon kind={own.kind} /></span>{/if}{/snippet}
{#if offers.length === 0}<Pieces {pieces} {small} {more} {page} />{/if}
{#each offers as o, i (i)}
	{#if i > 0}<span class="sign">{m.screen.or}</span>{/if}
	{#if o.holders[0]}<span class="what">{m.item.holder[o.holders[0].kind]}: <TargetLink target={o.holders[0].target} {page} />{o.holders.length > 1 && !rest ? ` ${m.screen.andOthers}` : ''}</span>{/if}
	{#if o.from}<Giver who={o.from.who} face={o.from.face} sells={o.from.sells} {page} />{/if}
	<!-- The recipe has the name of the thing itself: what it takes says more. -->
	{#if o.via.state === 'resolved' && !o.from?.sells && !(o.via.ref.type === 'recipe' && o.costs?.length)}<span class="what"><ViaLink via={o.via} level={o.level} {page} /></span>{/if}
	{#if o.gives}<span>{m.item.forRecipe}:</span>{/if}
	{#if o.level !== null}<span>{m.level} {o.level}</span>{/if}
	{#each o.costs ?? [] as s, j (j)}<span class="cost">{#if j > 0}<span class="sign">+</span>{/if}{#if s.kind === 'target'}<Mention target={s.target} picture={pictureOf(s.target)} amount={amountOf(s)} {page} />{:else}<GroupOf slot={s} {small} amount={amountOf(s)} {page} />{/if}</span>{/each}
	<!-- What one gets and how many more ways there are stay together at the end of the line. -->
	{#if (o.quantity.state === 'given' && o.quantity.value !== 1) || (rest && i === offers.length - 1)}
		<span class="end">
			{#if o.quantity.state === 'given' && o.quantity.value !== 1}
				{#if o.costs?.length}
					<span class="gets"><span aria-hidden="true">→</span>{@render sign()}<span class="raw">{m.item.gets(String(o.quantity.value))}</span><b aria-hidden="true"><Digits text={String(o.quantity.value)} {page} /></b></span>
				{:else}<span class="gets">{#if own.picture}{@render sign()}{/if}<b><Digits text={quantityText(o.quantity, m)} {page} /></b></span>{/if}
			{/if}
			{#if i === offers.length - 1}{@render others()}{/if}
		</span>
	{/if}
{/each}

<style>
	.what {
		flex: 1 1 7rem;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.what :global(a) {
		display: inline;
		line-height: 2.75rem;
	}
	.cost,
	.end,
	.gets {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		white-space: nowrap;
	}
	.end {
		gap: 0.4rem;
		margin-inline-start: auto;
	}
	.gets img {
		width: 1.6rem;
		height: 1.6rem;
		object-fit: contain;
	}
	.icon :global(svg) {
		display: block;
		width: 1.4rem;
		height: 1.4rem;
		fill: var(--ink);
	}
	.more {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 700;
	}
</style>
