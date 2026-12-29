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
	let { levels, products, small, page }: { levels: PersonLevel[]; /** What recipes make. */ products: { recipe: string; output: { type: string; id: string } }[]; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.person);
	const KINDS = ['given', 'quests', 'buys', 'unlocks'] as const;
	/** The thing that a recipe makes says more than the recipe. */
	const madeBy = (recipe: Target) => (recipe.state === 'resolved' && products.find((r) => r.recipe === recipe.ref.id && r.output.type === 'item')?.output.id) || null;
	const kindsOf = (l: PersonLevel) => KINDS.filter((kind) => l[kind].length > 0);
</script>

{#snippet given(l: PersonLevel)}<PersonRewards slots={l.given} {small} {page} />{/snippet}
{#snippet quests(l: PersonLevel)}<PersonQuests quests={l.quests} {small} {page} />{/snippet}
{#snippet buys(l: PersonLevel)}{#each l.buys as { what, count }, i (i)}<span><Digits text={m.openings.part[what](count)} {page} /></span>{/each}{/snippet}
{#snippet unlocks(l: PersonLevel)}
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

<div class="box">
	<div class="head" aria-hidden="true"><span></span>{#each KINDS as kind (kind)}<span><PersonSign of={kind} />{p[kind]}</span>{/each}</div>
	<ol>
		{#each levels as l (l.level)}
			<li class={{ empty: kindsOf(l).length === 0 }}>
				<p class="level"><span class="heard">{m.level} </span><strong>{l.level}</strong>{#if l.points.state === 'given' && l.points.value}<span class="points"><span class="heard">{p.points('')}</span><Digits text={String(l.points.value)} {page} /></span>{/if}</p>
				{#if kindsOf(l).length > 0}<dl>{#each kindsOf(l) as kind (kind)}<div class={kind}><dt><PersonSign of={kind} /><span>{p[kind]}</span></dt><dd>{#if kind === 'given'}{@render given(l)}{:else if kind === 'quests'}{@render quests(l)}{:else if kind === 'buys'}{@render buys(l)}{:else}{@render unlocks(l)}{/if}</dd></div>{/each}</dl>{/if}
			</li>
		{/each}
	</ol>
</div>

<style>
	.box {
		container-type: inline-size;
	}
	.heard,
	dt > span {
		position: absolute;
		clip-path: inset(50%);
	}
	ol {
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr);
		gap: 0 0.5rem;
		padding-block: 0.3rem;
		border-block-start: 1px solid var(--line);
	}
	.level {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin: 0.25rem 0;
		line-height: 1.2;
	}
	strong {
		display: grid;
		place-items: center;
		min-width: 2.2rem;
		height: 2.2rem;
		border-radius: 1.1rem;
		font-size: 1.125rem;
		color: var(--on-dark);
		background: var(--ink);
	}
	.empty .level {
		flex-direction: row;
		gap: 0.3rem;
		margin-block: 0;
	}
	.empty strong {
		height: 1.5rem;
		color: var(--quiet);
		background: none;
	}
	.points {
		font-size: 0.75rem;
		color: var(--quiet);
	}
	dl,
	dd {
		margin: 0;
	}
	dl > div {
		display: grid;
		grid-template-columns: 1.75rem minmax(0, 1fr);
		align-items: center;
	}
	dt {
		color: var(--quiet);
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
		min-height: 2.75rem;
		font-size: 0.9375rem;
	}
	.made {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
	}
	.head {
		display: none;
	}
	@container (min-width: 34rem) {
		.head,
		dl {
			display: grid;
			grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.7fr) minmax(0, 0.9fr) minmax(0, 1.3fr);
			gap: 0 0.6rem;
		}
		.head {
			grid-template-columns: 3.4rem minmax(0, 0.8fr) minmax(0, 1.7fr) minmax(0, 0.9fr) minmax(0, 1.3fr);
			padding-block: 0.4rem;
			font-size: 0.8125rem;
			font-weight: 700;
		}
		.head > span {
			display: flex;
			align-items: center;
			gap: 0.3rem;
		}
		dl > div {
			display: block;
			grid-row: 1;
		}
		dt {
			position: absolute;
			clip-path: inset(50%);
		}
		.given {
			grid-column: 1;
		}
		.quests {
			grid-column: 2;
		}
		.buys {
			grid-column: 3;
		}
		.unlocks {
			grid-column: 4;
		}
	}
</style>
