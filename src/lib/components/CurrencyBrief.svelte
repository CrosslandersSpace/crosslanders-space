<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import { filterQuery } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { CurrencyBrief, CurrencyGroup, CurrencyRow } from '../server/read-model/currency.ts';
	import Aside from './Aside.svelte';
	import Digits from './Digits.svelte';
	import GivenWays from './GivenWays.svelte';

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
	/** What it pays for stands with the merchants. */
	const others = $derived(brief.uses.filter((g) => g.kind !== 'buy'));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath, or the path of a view -->
{#snippet entries(group: CurrencyGroup<unknown>, title: string)}
	{#if group.rows.length > 0}
		<h3>{title} <Digits text={`(${group.total})`} {page} /></h3>
		<GivenWays rows={some(group.rows).map((row) => ({ ...row, via: row.target }))} {page}>
			{#snippet after(row)}{#if row.preference && row.preference !== 'not_given'}<span>{m.preference[row.preference]}</span>{/if}{/snippet}
		</GivenWays>
		{#if group.rows.some((r) => r.quantity.state !== 'given')}<Aside words={m.quantityUnknown} about={title} />{/if}
		{#if group.rows.some((r) => r.match === 'tags')}<Aside words={m.meetsCondition} about={title} />{/if}
	{:else}<Aside words={words.open(group.read, group.total)} about={title} />{/if}
{/snippet}
{#snippet all(group: CurrencyGroup<unknown>, title: string)}
	<!-- Only where some of them are not here. -->
	{#if whole && (group.total > SHOWN || group.rows.length < group.total)}<p class="links"><a href="{whole}#{group.key}"><Digits text={words.all(title, group.total)} {page} /></a></p>{/if}
{/snippet}

<h2 id="currency-ways">{m.acquisition}</h2>
{#if brief.ways.length + others.length > 0}<Aside words={words.some(SHOWN)} />{/if}
{#each brief.ways as group (group.key)}
	<section>
		{@render entries(group, m.method[group.kind])}
		{@render all(group, m.method[group.kind])}
		{#if group.kind === 'quest_reward' && errands}<p class="links"><a href="/{page.locale}/{viewById('G04').path}{errands}#found">{words.errands}</a></p>{/if}
	</section>
{/each}
{#if sold}
	<h3>{m.systems.sections.sales}</h3>
	<p class="links"><a href="/{page.locale}/{viewById('G06').path}{filterQuery('sales', { text: '', way: null, marks: [`gives:${brief.ref.id}`] })}">{m.filter.soldFor}</a></p>
{/if}
{#if brief.ways.length === 0 && !sold}<p class="unknown">{m.noInformation}</p>{/if}
{#if others.length > 0}
	<h2 id="currency-uses">{m.uses}</h2>
	{#each others as group (group.key)}
		<section>
			{@render entries(group, m.use[group.kind])}
			{@render all(group, m.use[group.kind])}
		</section>
	{/each}
{/if}
