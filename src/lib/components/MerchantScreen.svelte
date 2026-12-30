<script lang="ts">
	import type { Snippet } from 'svelte';
	import screen from '../../client/screen.ts?worker&url';
	import { backHref, type Back } from '../back.ts';
	import { shopPath } from '../contracts/links.ts';
	import { viewById } from '../contracts/views.ts';
	import type { Slot, WebShop } from '../contracts/web.ts';
	import { filterQuery } from '../filters.ts';
	import { said } from '../languages/plaza.ts';
	import { setGivers } from '../givers.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { PageContent } from '../server/read-model/read.ts';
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
	setGivers(() => ({ givers: content.selected?.givers ?? {}, faces }));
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
		: from ? { href: backHref(from, page.locale), words: m.filter.back(from.view ? said(from.view.title, page.locale) : m.search.site) }
		: { href: here + filterQuery(null, conditions), words: m.screen.toList }
	);
	const person = $derived(shop?.merchant.state === 'resolved' && shop.merchant.ref.type === 'character' ? shop.merchant.ref : null);
	const face = $derived(person && faces[person.id]);
	const label = $derived(!content.open?.byMerchant && shop?.name?.state === 'resolved' ? page.labelOf(shop.name) : null);
	/** Pictures and numbers can say what is asked for: a thing, or any of a group whose things are known. */
	const isDrawn = (slot: Slot) => slot.quantity.state === 'given' && (slot.kind === 'target' ? slot.target.state === 'resolved' : ((slot.kind === 'choice' ? slot.items : slot.matches) ?? []).length > 0);
	const isTile = (offer: WebShop['stock'][number]) => offer.target.state === 'resolved' && page.wordOf(offer.target.ref) !== null && (offer.costs ?? []).length > 0 && offer.costs!.every(isDrawn);
	/** The files name one thing several times, and say nothing of what sets the entries apart. */
	const keyOf = ({ target, costs, quantity }: WebShop['stock'][number]) => JSON.stringify([target, costs, quantity]);
	const drawn = $derived((shop?.stock ?? []).filter(isTile));
	const tiles = $derived(
		[...new Map(drawn.map((offer) => [keyOf(offer), offer])).values()].map(({ target, costs, quantity }) => {
			const plain = costsOf(costs);
			return plain
				? { target, price: { costs: plain, quantity, others: false } }
				: { target, pay: costs!, ...(quantity.state === 'given' && quantity.value !== 1 && { line: m.item.gets(String(quantity.value)) }) };
		})
	);
	const others = $derived((shop?.stock ?? []).filter((offer) => !isTile(offer)));
	const counted = $derived([...new Set((shop?.stock ?? []).flatMap((offer) => offer.countedInClient ?? []))]);
	const coins = $derived(content.currencies.filter((c) => c.currency.state === 'resolved'));
	/** A currency that was pressed leaves only those who take it. */
	const kept = $derived(content.selected ? content.selected.key : null);
	const left = $derived(kept === null ? content.merchants : content.merchants.filter((s) => content.takers.some((t) => t.position === s.position)));
	const first = $derived(content.merchants.find((s) => s.merchant.state === 'resolved' && faces[s.merchant.ref.id]) ?? content.merchants[0]);
	/** The pictures above the list lead to the currencies. */
	const beside = $derived(sections.filter((s) => s.key !== 'currencies'));
</script>

{#snippet list()}
	<GamePane name="list" key={`merchants ${kept} ${JSON.stringify(conditions)}`} label={p.all}>
		{#if chosen}<p class="title">{title}</p>{:else}{@render heading()}{/if}
		{#if sample && !chosen}<p class="note">{m.sampleData}</p>{/if}
		<div class="head">
			{#if beside.length > 1}<Sections sections={beside} selected={null} view="G06" {here} chips {page} />{/if}
			<ListFilter {filter} list={null} {here} behind {page} />
		</div>
		{#if coins.length > 0}
			<h2 class="raw">{p.currencies}</h2>
			<!-- Pressed once more it lets all merchants stand again. -->
			<div class="pay"><p class="coins">{#each coins as { key, currency } (key)}<Mention target={currency} picture={currency.state === 'resolved' ? small[currency.ref.id] : undefined} to={here + filterQuery(kept === key ? null : key, conditions)} current={kept === key} {page} />{/each}</p></div>
		{/if}
		<h2 class="raw">{kept === null ? p.all : p.takers}</h2>
		<MerchantTiles merchants={left} {faces} {small} current={shop?.position ?? null} list={kept} anchors={!chosen} {page} />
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
			{#if tiles.length < drawn.length}<Aside words={p.entries} />{/if}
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
			<!-- On a wide window they are what is left of the list beside it. -->
			<div class="takers">
				<h2>{p.takers}</h2>
				<MerchantTiles merchants={content.takers} {faces} {small} list={selected.key} {page} />
			</div>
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
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.35rem;
	}
	.head :global(ul) {
		margin: 0;
	}
	.head > :global(:is(p, ul, details)) {
		width: 100%;
		margin-block: 0.25rem;
	}
	/* In many languages the parts are too long for a phone: they are one line that moves sideways. */
	@media (max-width: 52rem) {
		.head > :global(nav) {
			width: 100%;
			min-width: 0;
		}
		.head.head :global(nav ul) {
			flex-wrap: nowrap;
			padding: 0.2rem;
			overflow-x: auto;
			scrollbar-width: thin;
		}
		.head :global(nav li) {
			flex: none;
		}
	}
	/* One line that moves sideways. The name of what is pointed at stands above it, outside of what is cut off. */
	.pay {
		position: relative;
		margin-block: 0.4rem;
	}
	.coins {
		display: flex;
		gap: 0.15rem;
		margin: 0;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.coins > :global(a) {
		position: static;
		flex: none;
	}
	@media (min-width: 52.01rem) {
		.takers {
			display: none;
		}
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
