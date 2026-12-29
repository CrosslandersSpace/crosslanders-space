<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { Quantity } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import { filterQuery } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { CurrencyBrief, CurrencyGroup, CurrencyRow } from '../server/read-model/currency.ts';
	import Aside from './Aside.svelte';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Where a currency comes from and what it is for, above its merchants. */
	let { brief, sold, page }: { brief: CurrencyBrief; sold: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const words = $derived(m.filter.currency);
	const whole = $derived(page.pathOf(brief.ref));
	/** The list of errands looks for the name, or for the number of a thing without one. */
	const name = $derived(page.nameOf(brief.ref) ?? (page.wordOf(brief.ref) ? brief.ref.id : null));
	const errands = $derived(brief.errands && name !== null && [...name].length <= MAX_TEXT ? filterQuery(null, { text: name, way: 'reward', marks: [] }) : null);
	const SHOWN = 6;
	/** One entry for each name first, because many quests can have the same one. */
	const some = (rows: CurrencyRow[]): CurrencyRow[] => {
		const nameOf = ({ target }: CurrencyRow) => (target.state === 'resolved' ? (page.nameOf(target.ref) ?? target.ref.id) : null);
		const names = rows.map(nameOf);
		const first = rows.filter((r, i) => names.indexOf(nameOf(r)) === i);
		const chosen = [...first, ...rows.filter((r) => !first.includes(r))].slice(0, SHOWN);
		return rows.filter((r) => chosen.includes(r));
	};
	const amount = (quantity: Quantity, say: (amount: string) => string) => (quantity.state === 'given' ? say(quantityText(quantity, m)) : m.quantityUnknown);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath, or the path of a view -->
{#snippet entries(group: CurrencyGroup<unknown>, title: string, say: ((amount: string) => string) | null)}
	<h3>{title} <Digits text={`(${group.total})`} {page} /></h3>
	{#if group.rows.length > 0}
		<ul>
			{#each some(group.rows) as row, i (i)}
				<li>
					{#if row.preference && row.preference !== 'not_given'}{m.preference[row.preference]}:{/if}
					<TargetLink target={row.target} {page} />
					{#if row.level !== null}({m.level} {row.level}){/if}
					{#if say}– <Digits text={amount(row.quantity, say)} {page} />{/if}
					{#if row.match === 'tags'}({m.meetsCondition}){/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}
{#snippet all(group: CurrencyGroup<unknown>, title: string)}
	{#if whole}<p class="links"><a href="{whole}#{group.key}"><Digits text={words.all(title, group.total)} {page} /></a></p>{/if}
{/snippet}

<h2 id="currency-ways">{m.acquisition}</h2>
{#if brief.ways.length + brief.uses.length > 0}<Aside words={words.some(SHOWN)} />{/if}
{#each brief.ways as group (group.key)}
	<section>
		{@render entries(group, m.method[group.kind], m.item.gets)}
		{#if group.rows.length === 0}<p class="unknown"><Digits text={words.open(group.read, group.total)} {page} /></p>{/if}
		{@render all(group, m.method[group.kind])}
		{#if group.kind === 'quest_reward' && errands}<p class="links"><a href="/{page.locale}/{viewById('G04').path}{errands}#found">{words.errands}</a></p>{/if}
	</section>
{/each}
{#if sold}
	<h3>{m.systems.sections.sales}</h3>
	<p class="links"><a href="/{page.locale}/{viewById('G06').path}{filterQuery('sales', { text: '', way: null, marks: [`gives:${brief.ref.id}`] })}">{m.filter.soldFor}</a></p>
{/if}
{#if brief.ways.length === 0 && !sold}<p class="unknown">{m.noInformation}</p>{/if}
{#if brief.uses.length > 0}
	<h2 id="currency-uses">{m.uses}</h2>
	{#each brief.uses as group (group.key)}
		<section>
			{@render entries(group, m.use[group.kind], group.kind === 'gift' ? null : m.item.needs[group.kind])}
			{#if group.kind === 'buy'}<p>{words.pays}</p>{:else if group.rows.length === 0}<p class="unknown"><Digits text={words.open(group.read, group.total)} {page} /></p>{/if}
			{@render all(group, m.use[group.kind])}
		</section>
	{/each}
{/if}
