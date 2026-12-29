<script lang="ts">
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import { backHref, type Back } from '../back.ts';
	import { shopPath } from '../contracts/links.ts';
	import { viewById } from '../contracts/views.ts';
	import type { Target, WebShop } from '../contracts/web.ts';
	import { filterQuery } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { PageContent } from '../server/read-model/read.ts';
	import type { TilePrice } from '../server/read-model/tiles.ts';
	import { costsOf } from '../prices.ts';
	import AboutPage from './AboutPage.svelte';
	import Aside from './Aside.svelte';
	import CurrencyBrief from './CurrencyBrief.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import GameText from './GameText.svelte';
	import Later from './Later.svelte';
	import ListFilter from './ListFilter.svelte';
	import Mention from './Mention.svelte';
	import MerchantTiles from './MerchantTiles.svelte';
	import PersonGifts from './PersonGifts.svelte';
	import RelatedPages from './RelatedPages.svelte';
	import Sections from './Sections.svelte';
	import SaidPrices from './SaidPrices.svelte';
	import TargetLink from './TargetLink.svelte';
	import type { SectionLink } from '../server/read-model/systems.ts';

	/** Everybody who sells something: left what one can pay with and the merchants, right the goods of one of them, or what a currency is for. */
	let { content, sections, small, faces, heading, title, sample, here, from = null, page }: {
		content: Extract<PageContent, { kind: 'merchants' }>;
		sections: SectionLink[];
		small: Record<string, Picture>;
		faces: Record<string, Picture>;
		heading: Snippet;
		title: string;
		sample: boolean;
		here: string;
		from?: Back | null;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const p = $derived(m.places.merchants);
	const view = viewById('G06');
	const { filter } = $derived(content);
	const shop = $derived(content.open?.shop ?? null);
	const selected = $derived(shop ? null : content.selected);
	const picture = $derived(selected?.currency.state === 'resolved' ? small[selected.currency.ref.id] : undefined);
	const chosen = $derived(shop !== null || selected !== null);
	const conditions = $derived({ text: filter.text, way: filter.way, marks: filter.chosen.map((k) => k.key) });
	const back = $derived(
		!chosen ? null
		: from ? { href: backHref(from, page.locale), words: m.filter.back(from.view?.title[page.locale === 'ja' ? 'ja' : 'en'] ?? m.search.site) }
		: { href: here + filterQuery(null, conditions), words: m.screen.toList }
	);
	const person = $derived(shop?.merchant.state === 'resolved' && shop.merchant.ref.type === 'character' ? shop.merchant.ref : null);
	const face = $derived(person && faces[person.id]);
	const label = $derived(shop?.name?.state === 'resolved' ? page.labelOf(shop.name) : null);
	const priced = $derived((shop?.stock ?? []).map((offer) => ({ offer, costs: costsOf(offer.costs) })));
	/** With a name and a price that can be drawn. */
	const isTile = (offer: WebShop['stock'][number]) => offer.target.state === 'resolved' && page.wordOf(offer.target.ref) !== null;
	/** The files name one thing several times, and say nothing of what sets the entries apart. */
	const keyOf = ({ target, price }: { target: Target; price: TilePrice }) => JSON.stringify([target, price.costs, price.quantity]);
	const every = $derived(priced.flatMap(({ offer, costs }) => (costs && isTile(offer) ? [{ target: offer.target, price: { costs, quantity: offer.quantity, others: false } }] : [])));
	const tiles = $derived(every.filter((t, i) => every.findIndex((other) => keyOf(other) === keyOf(t)) === i));
	const others = $derived(priced.flatMap(({ offer, costs }) => (costs && isTile(offer) ? [] : [offer])));
	const counted = $derived([...new Set((shop?.stock ?? []).flatMap((offer) => offer.countedInClient ?? []))]);
	const coins = $derived(content.currencies.filter((c) => c.currency.state === 'resolved'));
	const first = $derived(content.merchants[0]);
	/** The pictures above the list lead to the currencies. */
	const beside = $derived(sections.filter((s) => s.key !== 'currencies'));
</script>

{#snippet list()}
	<GamePane name="list" key={`merchants ${JSON.stringify(conditions)}`} label={p.all}>
		{#if chosen}<p class="title">{title}</p>{:else}{@render heading()}{/if}
		{#if sample && !chosen}<p class="note">{m.sampleData}</p>{/if}
		{#if beside.length > 1}<Sections sections={beside} selected={null} view="G06" {here} chips {page} />{/if}
		{#if coins.length > 0}
			<h2>{p.currencies}</h2>
			<p class="coins">{#each coins as { key, currency } (key)}<Mention target={currency} picture={currency.state === 'resolved' ? small[currency.ref.id] : undefined} to={here + filterQuery(key, { text: '', way: null, marks: [] })} current={selected?.key === key} {page} />{/each}</p>
		{/if}
		<h2>{p.all}</h2>
		<ListFilter {filter} list={null} {here} open={m.places.find} {page} />
		<MerchantTiles merchants={content.merchants} {faces} {small} current={shop?.position ?? null} anchors={!chosen} {page} />
		{#if !chosen}<RelatedPages {view} {page} /><AboutPage {page} />{/if}
	</GamePane>
{/snippet}

<svelte:head><script type="module" src={screen}></script></svelte:head>
<GameScreen form="menu" even {chosen} beside={chosen ? 'card' : first ? 'later' : null} {back} away={chosen && from !== null}>
	{#if !chosen}{@render list()}{/if}
	{#if shop}
		<GamePane name="facts" key="shop-{shop.position}" label={p.sells}>
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<div class="who">
				{#if face}<img src={face.path} width={face.width} height={face.height} alt="" fetchpriority="high" />{/if}
				<div>
					<h1>{#if label}<GameText word={label} {page} />{:else if shop.merchant.state === 'resolved'}<GameText word={page.wordOf(shop.merchant.ref)} otherwise={p.nameless} {page} />{:else}{p.nameless}{/if}</h1>
					{#if label && shop.merchant.state === 'resolved'}<p>{m.item.merchant}: <TargetLink target={shop.merchant} {page} /></p>
					{:else if person && page.pathOf(person)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
						<p><a href={page.pathOf(person)}>{p.toPerson}</a></p>
					{/if}
				</div>
			</div>
			<Aside words={m.stockNote} />
			{#each counted as n (n)}<Aside words={m.item.countedInClient(n)} />{/each}
			{#if content.open && content.open.places.length > 1}<Aside words={p.same(content.open.places.length)} />{/if}
			{#if tiles.length < every.length}<Aside words={p.entries} />{/if}
			{#if shop.stock.length === 0}<p class="unknown">{m.noInformation}</p>{/if}
			{#if tiles.length > 0}<PersonGifts things={tiles} {small} all {page} />{/if}
			{#if others.length > 0}<SaidPrices offers={others} titled={tiles.length > 0} {page} />{/if}
			<AboutPage {page} />
		</GamePane>
	{:else if selected}
		<GamePane name="facts" key="currency-{selected.key}" label={m.currency}>
			{#if sample}<p class="note">{m.sampleData}</p>{/if}
			<div class="who">
				{#if picture}<img class="coin" src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}
				<h1><TargetLink target={selected.currency} {page} /></h1>
			</div>
			{#if selected.brief}<CurrencyBrief brief={selected.brief} sold={selected.sold} {page} />{/if}
			<h2>{p.takers}</h2>
			<MerchantTiles merchants={content.takers} {faces} {small} {page} />
			<AboutPage {page} />
		</GamePane>
	{/if}
	{#if chosen}{@render list()}
	{:else if first}<Later of={shopPath(first.position, page.locale)} />{/if}
</GameScreen>

<style>
	:global([data-screen]) :is(:global(h1), .title) {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
		font-weight: 700;
	}
	h2 {
		margin: 0.75rem 0 0.35rem;
		font-size: 1rem;
	}
	.coins {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
		position: relative;
		margin: 0;
	}
	/* The name stands above the row from its beginning: at the end of one it would stick out. */
	.coins > :global(a) {
		position: static;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		margin-block-end: 0.5rem;
	}
	.who p {
		margin: 0;
	}
	.who img {
		flex: none;
		width: 5.5rem;
		height: 5.5rem;
		border-radius: 0.9rem;
		object-fit: cover;
		object-position: top;
		background: var(--stage);
	}
	.who .coin {
		width: 3.5rem;
		height: 3.5rem;
		object-fit: contain;
		background: none;
	}
</style>
