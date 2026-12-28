<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Slot } from '../contracts/web.ts';
	import { viewById } from '../contracts/views.ts';
	import { searchQuery } from '../search-address.ts';
	import { quantityText, slotText } from '../display.ts';
	import { factTitle, itemFacts, pieceText, type Fact, type FactKey, type Piece, type Shown } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts, Picture } from '../server/assets/shown.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import { iconOf } from '../item-icon.ts';
	import ItemIcon from './ItemIcon.svelte';
	import ModelView from './ModelView.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What a reader came for, at once: the picture, how to get the thing, what it is for, what it is. All of it stands in full below. */
	let {
		item,
		title,
		picture,
		model,
		page
	}: { item: Shown; title: Snippet; picture: Picture | null; model: ModelFacts | null; page: PageContext } = $props();
	const m = $derived(page.m);
	const facts = $derived(itemFacts(item, page));
	const shown = $derived([...facts.first, ...facts.second].filter((f) => f.short.length > 0));
	const startsWith = (...starts: string[]) => (f: Fact) => starts.some((s) => f.key.startsWith(s));
	const isWay = startsWith('opened-by', 'way-', 'more-sources', 'system-house');
	const isUse = startsWith('use-', 'system-building', 'system-offering', 'system-harvestSource');
	/** Where all of it stands below, with what is not certain about it. */
	const allOf = ({ key }: Fact): string => {
		if (key.startsWith('system-')) return `part-${key.slice('system-'.length)}`;
		if (key === 'way-none') return item.moreSources?.some((c) => c.reasons.length > 0) ? 'part-ways' : 'part-missing';
		return key === 'opened-by' || key === 'limit' ? `part-${key}` : key.startsWith('use-') ? 'part-uses' : 'part-ways';
	};
	type Offer = Extract<Piece, { kind: 'offer' }>['offer'];
	const isKnown = ({ via, level, costs }: Offer) => via.state === 'resolved' || level !== null || !!costs?.length;
	/** What is not known of a way is behind its mark. If nothing else is known of one, that stands there once. */
	const shownOf = ({ short, mark }: Fact) => {
		const any = short.some((p) => p.kind === 'offer' && isKnown(p.offer));
		return short.filter((p, i) => p.kind !== 'offer' || isKnown(p.offer) || (any ? !mark : i === 0));
	};
	/** That it can be dyed needs no title before it. */
	const isAlone = ({ short }: Fact) => short.length === 1 && short[0]!.kind === 'dyed';
	const titleOf = (key: FactKey) => (key === 'way-none' ? m.acquisition : factTitle(key, m));
</script>

{#snippet slot(s: Slot)}
	<span class="thing">{#if s.kind === 'target'}<TargetLink target={s.target} {page} />{:else}{slotText(s, m)}{/if} <b><Digits text={quantityText(s.quantity, m)} {page} /></b></span>
{/snippet}
{#snippet piece(p: Piece, fact: Fact)}
	{#if p.kind === 'offer'}
		<span class="offer">
			{#if p.offer.via.state === 'resolved' || !isKnown(p.offer)}<span><TargetLink target={p.offer.via} {page} /></span>{/if}
			{#if p.offer.level !== null}<span>{m.level} {p.offer.level}</span>{/if}
			{#if p.offer.quantity.state === 'given' ? p.offer.quantity.value !== 1 : !fact.mark}<span><Digits text={quantityText(p.offer.quantity, m)} {page} /></span>{/if}
			{#each p.offer.costs ?? [] as s, i (i)}{@render slot(s)}{/each}
		</span>
	{:else if p.kind === 'slot'}{@render slot(p.slot)}
	{:else if p.kind === 'thing'}
		<span class="thing">{#if p.preference}{m.preference[p.preference]}: {/if}<TargetLink target={p.target} {page} />{#if p.quantity} <b><Digits text={quantityText(p.quantity, m)} {page} /></b>{/if}</span>
	{:else if p.kind === 'label'}<GameText word={page.labelOf(p.label)} {page} />
	{:else if p.kind === 'more'}<span><a class="more" href="#{allOf(fact)}-all">{pieceText(p, page)}</a></span>
	{:else}<span><Digits text={pieceText(p, page)} {page} /></span>{/if}
{/snippet}
{#snippet mark(fact: Fact)}
	{#if fact.mark}<span><a class="mark" href="#{allOf(fact)}-all">{m.systems.mark[fact.mark.state]}</a></span>{/if}
{/snippet}
{#snippet row(fact: Fact)}
	<div class="row">
		<dt>{titleOf(fact.key)}</dt>
		<dd>
			{#each shownOf(fact) as p, i (i)}{#if p.kind !== 'open' || !fact.mark}{@render piece(p, fact)}{/if}{/each}
			{@render mark(fact)}
		</dd>
	</div>
{/snippet}

<div class={['top', { alone: !picture && !model }]}>
	<div class="name">{#if !picture && !model}<ItemIcon kind={iconOf(item.kind, item.classification.map((c) => c.kind))} />{/if}<div>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
			{#if item.kind}<p class="kind"><a href="/{page.locale}/{viewById('I01V').path}{searchQuery({ text: '', categories: [], method: null, kind: item.kind })}">{m.item.kinds[item.kind]}</a></p>{/if}{@render title()}</div></div>
	{#if picture || model}
		<div class="look">
			<!-- The name stands beside it. -->
			{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}
			{#if model}<ModelView id={item.id} facts={model} {page} />{/if}
		</div>
	{/if}
	<div class="facts">
		<dl>
			{#each shown.filter(isWay) as fact (fact.key)}{@render row(fact)}{/each}
			{#each shown.filter(isUse) as fact (fact.key)}{@render row(fact)}{/each}
		</dl>
		<dl class="small">
			{#each shown.filter((f) => !isWay(f) && !isUse(f)) as fact (fact.key)}
				<div>
					<dt>{titleOf(fact.key)}</dt>
					<dd>
						{#if isAlone(fact)}✓<span class="raw">{m.seen.yes}</span>{:else}{#each fact.short as p, i (i)}{i > 0 ? ' / ' : ''}{#if p.kind !== 'open' || !fact.mark}{@render piece(p, fact)}{/if}{/each}{/if}
						{@render mark(fact)}
					</dd>
				</div>
			{/each}
		</dl>
	</div>
</div>

<style>
	.top {
		display: grid;
		gap: 0.5rem 2rem;
	}
	.name {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.name :global(.kind-icon) {
		flex: none;
		width: 4rem;
	}
	.kind {
		margin: 0;
		font-size: 0.875rem;
	}
	.name :global(h1) {
		margin-block: 0.25rem;
		word-break: auto-phrase;
	}
	.look,
	.facts {
		min-width: 0;
	}
	img {
		display: block;
		width: 100%;
		max-width: 32rem;
		height: auto;
		margin-inline: auto;
	}
	/* The model takes the place of the picture, and what is said about it comes with it. */
	.look:has(:global([data-part='stage']:not([hidden]))) img,
	.look:not(:has(:global([data-part='stage']:not([hidden])))) :global(.model > .note) {
		display: none;
	}
	.look :global(.model) {
		border: 0;
		margin: 0;
		padding: 0;
		text-align: center;
	}
	.look :global(.model h2) {
		margin: 0;
		font-size: 0.875rem;
		font-weight: normal;
		color: var(--quiet);
	}
	.look :global([data-part='open']) {
		border: 0;
		border-radius: 1.4rem;
		padding-inline: 1.25rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--chosen);
	}
	dl {
		margin: 0;
		display: grid;
		gap: 0.6rem;
	}
	dd {
		margin: 0;
	}
	.row {
		display: grid;
		grid-template-columns: minmax(5.5rem, auto) 1fr;
		gap: 0.25rem 0.75rem;
		align-items: baseline;
	}
	.row dt {
		padding: 0.2rem 0.6rem;
		border-radius: 1rem;
		background: var(--text);
		color: var(--page);
		font-size: 0.875rem;
		text-align: center;
	}
	.row dd,
	.offer {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.9rem;
	}
	.offer {
		flex-basis: 100%;
	}
	.small {
		margin-block-start: 1.25rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.75rem;
	}
	.small dt {
		font-size: 0.8125rem;
		font-weight: normal;
		color: var(--quiet);
	}
	/* A larger target, without moving the lines apart. */
	:is(.facts, .kind) :global(a) {
		padding-block: 0.4rem;
	}
	.mark {
		font-size: 0.8125rem;
		color: var(--quiet);
	}
	@media (min-width: 50rem) {
		.top:not(.alone) {
			grid-template: 'look name' auto 'look facts' 1fr / minmax(0, 1fr) minmax(0, 1fr);
		}
		.top:not(.alone) .name {
			grid-area: name;
		}
		.top:not(.alone) .look {
			grid-area: look;
		}
		.top:not(.alone) .facts {
			grid-area: facts;
		}
	}
</style>
