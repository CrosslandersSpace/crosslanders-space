<script lang="ts">
	import type { WebProgression } from '../contracts/web.ts';
	import type { ListRecord } from '../server/read-model/read.ts';
	import { collectionAnchor, shopAnchor } from '../contracts/links.ts';
	import { listMarks, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	let { record, page }: { record: Exclude<ListRecord, WebProgression>; page: PageContext } = $props();
	const m = $derived(page.m);
	const OPEN_LIMIT = 5;
	const marks = $derived(record.type === 'shop' ? listMarks(record.stock.map((offer) => offer.costs)) : []);
</script>

<section class="card">
	{#if record.type === 'recipe'}
		<h2><TargetLink target={{ state: 'resolved', ref: { type: 'recipe', id: record.id } }} {page} /></h2>
		<RecipeOptions recipe={record} level={3} {page} />
	{:else if record.type === 'shop'}
		<h2 id={shopAnchor(record.position)}><TargetLink target={record.merchant} {page} /></h2>
		<p>{m.currencies}:</p>
		<ul class="links">
			{#each record.currencies as target, i (i)}<li><TargetLink {target} {page} /></li>{:else}
				<li class="unknown">{m.gap.not_given}</li>
			{/each}
		</ul>
		{#if record.stock.length > 0}
			<p>{m.stockNote}</p>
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
		<h3>{m.contents}</h3>
		<ul class="links">
			{#each record.items ?? record.members ?? [] as target, i (i)}
				<li><TargetLink {target} {page} /></li>
			{/each}
		</ul>
		{#if record.rewards}
			<h3>{m.rewards}</h3>
			<Slots
				slots={record.rewards.map((r) => ({ kind: 'target', conditional: false, tags: null, ...r }))}
				{page}
			/>
		{/if}
	{/if}
</section>
