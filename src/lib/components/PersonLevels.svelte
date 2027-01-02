<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { PersonLevel } from '../server/read-model/person.ts';
	import Digits from './Digits.svelte';
	import FeatureName from './FeatureName.svelte';
	import Mention from './Mention.svelte';
	import PersonQuests from './PersonQuests.svelte';
	import PersonRewards from './PersonRewards.svelte';
	import PersonSign from './PersonSign.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The levels of a friendship. Its four kinds each have a column, or on a narrow screen a sign: what one gets, does, can buy and learns are never one. */
	let { levels, products, small, goods, page }: { levels: PersonLevel[]; /** What recipes make. */ products: { recipe: string; output: { type: string; id: string } }[]; small: Record<string, Picture>; /** The list that a number of things in shops opens. null: there is none. */ goods: string | null; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.person);
	const KINDS = ['given', 'quests', 'buys', 'unlocks'] as const;
	/** The thing that a recipe makes says more than the recipe. */
	const madeBy = (recipe: Target) => (recipe.state === 'resolved' && products.find((r) => r.recipe === recipe.ref.id && r.output.type === 'item')?.output.id) || null;
	const kindsOf = (l: PersonLevel) => KINDS.filter((kind) => l[kind].length > 0 || (kind === 'unlocks' && l.usable.length > 0));
	/** A kind that no level has leaves its room to the others, and a level without any says nothing. */
	const kinds = $derived(KINDS.filter((kind) => levels.some((l) => kindsOf(l).includes(kind))));
	const shown = $derived(levels.filter((l) => kindsOf(l).length > 0));
</script>

{#snippet given(l: PersonLevel)}<PersonRewards slots={l.given} {small} {page} />{/snippet}
{#snippet quests(l: PersonLevel)}<PersonQuests quests={l.quests} {small} {page} />{/snippet}
{#snippet buys(l: PersonLevel)}{#each l.buys as { what, count }, i (i)}{#if goods}<button type="button" popovertarget={goods}><Digits text={m.openings.part[what](count)} {page} /></button>{:else}<span><Digits text={m.openings.part[what](count)} {page} /></span>{/if}{/each}{/snippet}
{#snippet unlocks(l: PersonLevel)}
	{#each l.usable as target, i (i)}<Mention {target} picture={target.state === 'resolved' ? small[target.ref.id] : undefined} {page} />{/each}
	{#each l.unlocks as { target, feature, parts }, i (i)}
		{#if !feature}<TargetLink {target} {page} />
		{:else if parts.length === 0}<span>{#if feature.use}{m.openings.use[feature.use]}{:else}<FeatureName name={feature.name} {page} />{/if}</span>{/if}
		{#each parts as { what, count, station, recipes }, j (j)}
			{#if recipes?.refs.some((r) => r.state === 'resolved')}
				{#each recipes.refs as r, k (k)}
					{#if madeBy(r)}<Mention target={{ state: 'resolved', ref: { type: 'item', id: madeBy(r)! } }} picture={small[madeBy(r)!]} {page} />{:else}<TargetLink target={r} {page} />{/if}
				{/each}
			{:else}
				<span class="made">{#if station?.state === 'resolved'}<Mention target={station} picture={small[station.ref.id]} {page} />{/if}<Digits text={m.openings.part[what](count)} {page} /></span>
			{/if}
		{/each}
	{/each}
{/snippet}

<div class="box"><div class={['table', ...kinds.map((kind) => `with-${kind}`)]}>
	<div class="head" aria-hidden="true"><span></span>{#each kinds as kind (kind)}<span class={kind}><PersonSign of={kind} />{p[kind]}</span>{/each}</div>
	<ol>
		{#each shown as l (l.level)}
			<li>
				<p class="level"><span class="raw">{m.level} </span><strong>{l.level}</strong></p>
				<dl>{#each kindsOf(l) as kind (kind)}<div class={kind}><dt><PersonSign of={kind} /><span class="raw">{p[kind]}</span></dt><dd>{#if kind === 'given'}{@render given(l)}{:else if kind === 'quests'}{@render quests(l)}{:else if kind === 'buys'}{@render buys(l)}{:else}{@render unlocks(l)}{/if}</dd></div>{/each}</dl>
			</li>
		{/each}
	</ol>
</div></div>

<style>
	.box {
		container-type: inline-size;
	}
	ol {
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr);
		gap: 0 0.5rem;
		margin: 0;
		border-block-start: 1px solid var(--line);
	}
	.level {
		margin: 0.45rem 0 0;
	}
	strong {
		display: grid;
		place-items: center;
		width: 1.9rem;
		height: 1.9rem;
		border-radius: 0.95rem;
		color: var(--on-dark);
		background: var(--ink);
	}
	dl,
	dd {
		min-width: 0;
		margin: 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: 1.75rem minmax(0, 1fr);
	}
	dt {
		padding-block-start: 0.75rem;
		color: var(--quiet);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.6rem;
		min-height: 2.75rem;
		font-size: 0.9375rem;
	}
	dd > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	button {
		min-height: 2.75rem;
		padding: 0.15rem 0.7rem;
		border: 0;
		border-radius: 0.9rem;
		font: inherit;
		line-height: 1.3;
		text-align: start;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
	.made {
		display: inline-flex;
		flex-wrap: wrap;
		min-width: 0;
		overflow-wrap: anywhere;
		align-items: center;
		gap: 0.2rem;
	}
	.head {
		display: none;
	}
	@container (min-width: 34rem) {
		/* A kind without a column takes no width. */
		.table {
			--given: 0;
			--quests: 0;
			--buys: 0;
			--unlocks: 0;
		}
		.with-given {
			--given: minmax(0, 0.7fr);
		}
		.with-quests {
			--quests: minmax(0, 2.2fr);
		}
		.with-buys {
			--buys: minmax(0, 0.7fr);
		}
		.with-unlocks {
			--unlocks: minmax(0, 1fr);
		}
		.head,
		dl {
			display: grid;
			grid-template-columns: var(--given) var(--quests) var(--buys) var(--unlocks);
		}
		.head {
			grid-template-columns: 2.75rem var(--given) var(--quests) var(--buys) var(--unlocks);
			padding-block: 0.2rem;
			font-size: 0.8125rem;
			font-weight: 700;
			line-height: 1.25;
		}
		.head > span {
			display: flex;
			align-items: center;
			gap: 0.3rem;
		}
		dl > div {
			display: block;
			grid-row: 1;
			padding-inline-end: 0.6rem;
		}
		dt {
			position: absolute;
			clip-path: inset(50%);
		}
		dl > .given {
			grid-column: 1;
		}
		dl > .quests {
			grid-column: 2;
		}
		dl > .buys {
			grid-column: 3;
		}
		dl > .unlocks {
			grid-column: 4;
		}
		.head > .given {
			grid-column: 2;
		}
		.head > .quests {
			grid-column: 3;
		}
		.head > .buys {
			grid-column: 4;
		}
		.head > .unlocks {
			grid-column: 5;
		}
	}
	/* The name of a picture at the right edge goes to the left, where there is room. */
	@media (min-width: 52.01rem) {
		.unlocks :global(.mention .name) {
			inset-inline: auto 0;
		}
	}
	/* On a narrow one it lies over its row, which is as wide as there is room. */
	@media (max-width: 52rem) {
		dd {
			position: relative;
		}
		dd :global(.mention.pictured) {
			position: static;
		}
		dd :global(.mention.pictured .name) {
			inset-inline: 0 auto;
			max-width: 100%;
		}
	}
</style>
