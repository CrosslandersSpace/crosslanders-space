<script lang="ts">
	import type { WebProgression } from '../contracts/web.ts';
	import type { ListRecord } from '../server/read-model/read.ts';
	import { shopAnchor } from '../contracts/links.ts';
	import { listMarks, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import CollectionCard from './CollectionCard.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * `own`: with places for the reader's own records of what a collection has.
	 * `places`: of all merchants for which this one stands, itself first. `noted`: the page has the note about what is offered.
	 */
	let { record, own = false, places = [], noted = false, page }: { record: Exclude<ListRecord, WebProgression>; own?: boolean; places?: number[]; noted?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const OPEN_LIMIT = 5;
	const counted = $derived(record.type === 'shop' ? [...new Set(record.stock.flatMap((offer) => offer.countedInClient ?? []))] : []);
	const marks = $derived(record.type === 'shop' ? listMarks(record.stock.map((offer) => offer.costs)) : []);
</script>

<section class="card">
	{#if record.type === 'recipe'}
		<h2><TargetLink target={{ state: 'resolved', ref: { type: 'recipe', id: record.id } }} {page} /></h2>
		<RecipeOptions recipe={record} level={3} {page} />
	{:else if record.type === 'shop'}
		<!-- A bare "not confirmed" would be a heading that says nothing. -->
		<h2 id={shopAnchor(record.position)}>{#if record.name?.state === 'resolved'}<GameText word={page.labelOf(record.name)} {page} />{:else}{#if record.merchant.state !== 'resolved'}{m.item.merchant}:{/if} <TargetLink target={record.merchant} {page} />{/if}</h2>
		{#if record.name?.state === 'resolved'}<p>{m.item.merchant}: <TargetLink target={record.merchant} {page} /></p>{/if}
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
			{#each counted as n (n)}<p class="note">{m.item.countedInClient(n)}</p>{/each}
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
		<CollectionCard {record} {own} {page} />
	{/if}
</section>
