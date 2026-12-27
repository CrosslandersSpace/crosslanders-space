<script lang="ts">
	import type { WebProgression } from '../contracts/web.ts';
	import type { ListRecord } from '../server/read-model/read.ts';
	import { collectionAnchor, shopAnchor } from '../contracts/links.ts';
	import { listMarks, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import CollectionPlace from './CollectionPlace.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import RecordOpen from './RecordOpen.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * `own`: with places for the reader's own records of what a collection has.
	 * `places`: of all merchants for which this one stands, itself first. `noted`: the page has the note about what is offered.
	 */
	let { record, own = false, places = [], noted = false, page }: { record: Exclude<ListRecord, WebProgression>; own?: boolean; places?: number[]; noted?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	/** Nothing can be noted here about a member whose name is not for readers. */
	const uncounted = $derived(
		new Set((record.type === 'collection' ? record.items ?? [] : []).flatMap((t) => (t.state === 'resolved' && !page.wordOf(t.ref) ? [t.ref.id] : []))).size
	);
	const marked = $derived(record.type === 'collection' && (record.items ?? []).some((t) => t.state === 'resolved' && page.wordOf(t.ref)));
	const OPEN_LIMIT = 5;
	const marks = $derived(record.type === 'shop' ? listMarks(record.stock.map((offer) => offer.costs)) : []);
</script>

<section class="card">
	{#if record.type === 'recipe'}
		<h2><TargetLink target={{ state: 'resolved', ref: { type: 'recipe', id: record.id } }} {page} /></h2>
		<RecipeOptions recipe={record} level={3} {page} />
	{:else if record.type === 'shop'}
		<!-- A bare "not confirmed" would be a heading that says nothing. -->
		<h2 id={shopAnchor(record.position)}>{#if record.merchant.state !== 'resolved'}{m.item.merchant}:{/if} <TargetLink target={record.merchant} {page} /></h2>
		{#if places.length > 1}
			<p>{#each places.slice(1) as place (place)}<span id={shopAnchor(place)}></span>{/each}{m.filter.sameOffers(places.length)}</p>
		{/if}
		<p>{m.currencies}:</p>
		<ul class="links">
			{#each record.currencies as target, i (i)}<li><TargetLink {target} {page} /></li>{:else}
				<li class="unknown">{m.gap.not_given}</li>
			{/each}
		</ul>
		{#if record.stock.length > 0}
			{#if !noted}<p>{m.stockNote}</p>{/if}
			<!-- Closed when long: a merchant can offer more than a hundred things. -->
			<details open={record.stock.length <= OPEN_LIMIT}>
				<summary>{m.offers(record.stock.length)}</summary>
				<ul>
					{#each record.stock as offer, i (i)}
						<li>
							<TargetLink target={offer.target} {page} />
							<Digits text={quantityText(offer.quantity, m)} {page} />
							<p class="part">{m.costs}</p>
							<Slots slots={offer.costs} marks={marks[i]} prefix="{shopAnchor(record.position)}-list" {page} />
						</li>
					{/each}
				</ul>
			</details>
		{:else}
			<p class="unknown">{m.noInformation}</p>
		{/if}
	{:else}
		<h2 id={collectionAnchor(record.id)}><GameText word={page.wordOf(record)} {page} /></h2>
		<CollectionPlace collection={record} {page} />
		<h3>{m.contents}</h3>
		<ul class="links">
			{#each record.items ?? record.members ?? [] as target, i (i)}
				<li>
					<TargetLink {target} {page} />
					{#if own && target.state === 'resolved' && target.ref.type === 'item' && page.wordOf(target.ref)}<span class="own" data-record="item:{target.ref.id}"></span>{/if}
				</li>
			{/each}
		</ul>
		{#if own && record.items?.length}
			<!-- What the reader has of it. The whole is known only if every member is. Those whose name is not shown are left out. -->
			<ul class="note" data-share={record.items.every((t) => t.state === 'resolved') ? 'whole' : 'part'} data-uncounted={uncounted} hidden></ul>
			{#if marked}<RecordOpen collection={{ id: record.id, uncounted }} {page} />{/if}
		{/if}
		{#if record.rewards}
			<h3>{m.rewards}</h3>
			{#if record.grantCondition === 'not_given'}<p class="unknown">{m.collection.grant}</p>{/if}
			<Slots
				slots={record.rewards.map((r) => ({ kind: 'target', conditional: false, tags: null, ...r }))}
				{page}
			/>
		{/if}
	{/if}
</section>
