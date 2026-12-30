<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { EntityRef, Quantity } from '../contracts/web.ts';
	import { countSame, listMarks, quantityText } from '../display.ts';
	import { DEALS, filterQuery, type Deal } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Filter } from '../server/read-model/narrow.ts';
	import type { Goods } from '../server/read-model/source.ts';
	import Aside from './Aside.svelte';
	import Digits from './Digits.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What is in trade. One choice shows its prices; without one an entry only says which there are, so that no two prices are mixed. */
	let { goods, filter, page }: { goods: Goods[]; filter: Filter; page: PageContext } = $props();
	const m = $derived(page.m);
	const words = $derived(m.filter.goods);
	const keyOf = (deal: Deal) => `deal:${deal}`;
	const deal = $derived(DEALS.find((d) => filter.chosen.some((k) => k.key === keyOf(d))) ?? null);
	const others = $derived(filter.chosen.filter((k) => k.group !== 'deal').map((k) => k.key));
	const hrefOf = (d: Deal | null) => {
		const marks = d ? [...others, keyOf(d)] : others;
		return `/${page.locale}/${viewById('G06').path}${filterQuery('goods', { text: filter.text, way: filter.way, marks })}${marks.length > 0 || filter.text ? '#found' : ''}`;
	};
	const choices = $derived(DEALS.flatMap((d) => filter.options.find((o) => o.key === keyOf(d)) ?? []).map((o) => ({ deal: DEALS.find((d) => keyOf(d) === o.key)!, count: o.count })));
	const ref = (id: string): EntityRef => ({ type: 'item', id });
	const names = $derived(goods.map((g) => page.nameOf(ref(g.id))));
	const isTwin = (id: string) => {
		const name = page.nameOf(ref(id));
		return name === null || names.indexOf(name) !== names.lastIndexOf(name);
	};
	/** The same long list of things stands once on the page. */
	const marks = $derived(deal === 'buy' ? listMarks(goods.flatMap((g) => countSame(g.buy.rows).map(({ one }) => one.costs ?? []))) : []);
	const place = (entry: number, offer: number) => goods.slice(0, entry).reduce((n, g) => n + countSame(g.buy.rows).length, 0) + offer;
	const totalOf = (g: Goods, d: Deal) => (d === 'sell' ? g.sell.length : g[d].total);
	const partOf = { buy: 'get-buy', sell: 'part-sell', exchange: 'use-buy', exchange_condition: 'use-buy' } as const satisfies Record<Deal, string>;
	const amount = (quantity: Quantity, say: (amount: string) => string) => (quantity.state === 'given' ? say(quantityText(quantity, m)) : m.quantityUnknown);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath, or the path of a view -->
<!-- The choices lead to what was found: the form says that, but only if something narrows the list. -->
<span id={filter.active || filter.ignored ? undefined : 'found'}></span><Aside words={words.note} />
<nav aria-label={words.choose}>
	<ul class="links">
		<li><a href={hrefOf(null)} aria-current={deal === null ? 'true' : undefined}>{words.every}</a></li>
		{#each choices as c (c.deal)}
			<li><a href={hrefOf(c.deal)} aria-current={c.deal === deal ? 'true' : undefined}><Digits text={`${words.deals[c.deal]} (${c.count})`} {page} /></a></li>
		{/each}
	</ul>
</nav>
{#if deal}<p>{words.means[deal]}</p>{/if}
{#if deal === 'buy' && goods.some((g) => g.buy.rows.some((o) => o.via.state === 'not_given' || o.quantity.state !== 'given'))}<Aside words={words.buyOpen} />{/if}
{#if deal === 'buy' && goods.some((g) => g.buy.rows.some((o) => o.gives))}<Aside words={m.item.forRecipeOpen} />{/if}
{#if deal === 'sell'}<Aside words={[m.filter.salesNote, ...(goods.some((g) => g.sell.length > 1) ? [m.filter.salesOptions] : [])].join(m.systems.space)} />{/if}
<ul>
	{#each goods as g, i (g.id)}
		<li>
			<TargetLink target={{ state: 'resolved', ref: ref(g.id) }} {page} />
			{#if isTwin(g.id)}<span class="unknown">{m.systems.numberHere(g.id)}</span>{/if}
			{#if deal === null}
				{#each DEALS.filter((d) => totalOf(g, d) > 0) as d (d)}
					<p>{words.deals[d]} {#if d !== 'sell'}– <a href="{page.pathOf(ref(g.id))}#{partOf[d]}"><Digits text={words.of(totalOf(g, d))} {page} /></a>{/if}</p>
				{/each}
			{:else if deal === 'sell'}
				{#each g.sell as slots, option (option)}
					{#if g.sell.length > 1}<p class="part">{m.systems.option(option + 1)}</p>{/if}
					<Slots {slots} {page} />
				{/each}
			{:else}
				<ul>
					{#if deal === 'buy'}
						{#each countSame(g.buy.rows) as { one: offer, count }, n (n)}
							<li>
								{#if offer.gives}{m.item.forRecipe}:{/if}
								{#if offer.via.state !== 'not_given' || !offer.costs}{m.item.merchant}: <TargetLink target={offer.via} {page} />{/if}
								{#if offer.quantity.state === 'given'}<Digits text={quantityText(offer.quantity, m)} {page} />{/if}
								{#if count > 1}{m.sameEntries(count)}{/if}
								{#if offer.costs}
									<p class="part">{m.costs}</p>
									<Slots slots={offer.costs} marks={marks[place(i, n)]} {page} />
								{/if}
							</li>
						{/each}
					{:else}
						{#each countSame(g[deal].rows) as { one: offer, count }, n (n)}
							<li>
								<TargetLink target={offer.target} {page} />
								{#if offer.purchaseQuantity.state === 'given'}<Digits text={quantityText(offer.purchaseQuantity, m)} {page} />{/if}
								– <Digits text={amount(offer.quantity, m.item.needs.buy)} {page} />
								{#if offer.merchant.state === 'resolved'}· {m.item.merchant}: <TargetLink target={offer.merchant} {page} />{/if}
								{#if count > 1}{m.sameEntries(count)}{/if}
							</li>
						{/each}
					{/if}
				</ul>
				{#if g[deal].total > g[deal].rows.length}
					<p class="links"><a href="{page.pathOf(ref(g.id))}#{partOf[deal]}"><Digits text={words.first(g[deal].rows.length, g[deal].total)} {page} /></a></p>
				{/if}
			{/if}
		</li>
	{/each}
</ul>
