<script lang="ts">
	import { ITEM_SYSTEMS, type ClaimState as State, type ItemSystems } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import CostOptions from './CostOptions.svelte';
	import Labels from './Labels.svelte';
	import OfferingFacts from './OfferingFacts.svelte';
	import PlacementFacts from './PlacementFacts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `listed`: one of many on a page that has the title and the note of the system itself. */
	let { systems, listed = false, page }: { systems: ItemSystems; listed?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	/** In a list the name of the item is a heading too. */
	const sub = $derived(listed ? 'h4' : 'h3');
	const footprint = $derived(systems.footprint);
	const present = $derived(ITEM_SYSTEMS.filter((s) => systems[s] !== undefined));
</script>

<!-- Several settings of the game files can be the same item. None of them is the main one. -->
{#snippet which(all: { settings: number }[], i: number)}
	{#if all.length > 1}<svelte:element this={sub}>{m.variant(i + 1)}</svelte:element>{/if}
	{#if all[i]!.settings > 1}<p class="note">{m.settings(all[i]!.settings)}</p>{/if}
{/snippet}
{#snippet name(state: State)}
	{#if state !== 'confirmed_source'}<p>{m.name}: <ClaimState claim={{ state, reasons: [] }} {page} /></p>{/if}
{/snippet}

{#if !listed && present.length > 0}<p class="note">{m.basis}</p>{/if}
{#each present as system (system)}
	{#if !listed}
		<h2>{m.titles[system]}</h2>
		<p class="note">{m.notes[system]}</p>
	{/if}
	{#if system === 'building'}
		{#each systems.building! as b, i (i)}
			{@render which(systems.building!, i)}
			{@render name(b.nameState)}
			{#if b.materials}
				<svelte:element this={sub}>{m.materials}</svelte:element>
				<ClaimState block claim={b.materials} {page} />
				{#if b.materials.value}<CostOptions options={b.materials.value} {page} />{/if}
			{/if}
			{#if b.placement}
				<svelte:element this={sub}>{m.titles.placement}</svelte:element>
				<PlacementFacts placement={b.placement} {page} />
			{/if}
		{/each}
	{:else if system === 'placement'}
		<PlacementFacts placement={systems.placement!} {page} />
	{:else if system === 'footprint'}
		<ClaimState block claim={systems.footprint!} {page} />
		{#if footprint?.value}
			{#each footprint.value.sizes as s, i (i)}
				<p>{m.cells(s.depth, s.width, s.height)}</p>
				{#if footprint.value.sizes.length > 1}<p class="note">{m.settings(s.settings)}</p>{/if}
			{/each}
			{#if footprint.value.axisBasis !== 'checked_in_game'}<p>{m.axesInferred}</p>{/if}
		{/if}
	{:else if system === 'mount' || system === 'emote'}
		{#each systems[system]! as g, i (i)}
			{@render which(systems[system]!, i)}
			{@render name(g.nameState)}
			{#if g.appearance}
				<p>
					{#if g.appearance.value}{m.named}: {g.appearance.value.map((a) => m.asset[a]).join(', ')}.{/if}
					<ClaimState claim={g.appearance} {page} />
				</p>
			{/if}
			{#if g.acquisition}
				<svelte:element this={sub}>{m.acquisition}</svelte:element>
				<ClaimState block claim={g.acquisition} {page} />
				{#if g.acquisition.value}
					<ul>
						{#each g.acquisition.value as way, j (j)}
							<li>
								{page.m.method[way.method]}: <TargetLink target={way.via} {page} />
								{#if way.level !== null}({page.m.level} {way.level}){/if}
								{#if way.quantity.state === 'given'}{m.raw(way.quantity.value)}{/if}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		{/each}
	{:else if system === 'house'}
		{#each systems.house! as h, i (i)}
			{@render which(systems.house!, i)}
			<ClaimState block claim={h} {page} />
			{#if h.value}
				<p>{m.houseNumber}: {h.value.number.state === 'given' ? h.value.number.value : page.m.gap.not_given}</p>
				<svelte:element this={sub}>{m.purchase}</svelte:element>
				<CostOptions options={h.value.purchase} {page} />
			{/if}
		{/each}
	{:else if system === 'resource'}
		{#each systems.resource! as r, i (i)}
			{@render which(systems.resource!, i)}
			<ul>
				{#each r.classes.value ?? [] as c, j (j)}<li>{m.groups[c.group]}: <Labels labels={[c]} {page} /></li>{/each}
				{#if r.classes.state !== 'confirmed_source'}<li>{m.groups.unknown}: <ClaimState claim={r.classes} {page} /></li>{/if}
				{#each [{ title: m.season, claim: r.season }, { title: m.rarity, claim: r.rarity }] as { title, claim } (title)}
					{#if claim}
						<li>
							{title}:
							{#if claim.value}<Labels labels={claim.value} {page} />{/if}
							<ClaimState {claim} {page} />
						</li>
					{/if}
				{/each}
			</ul>
		{/each}
	{:else if system === 'harvestSource'}
		{#each systems.harvestSource! as h, i (i)}
			{@render which(systems.harvestSource!, i)}
			<p>
				{m.tool}:
				{#if h.tool.value}<TargetLink target={h.tool.value} {page} />{/if}
				<ClaimState claim={h.tool} {page} />
			</p>
		{/each}
	{:else if system === 'offering'}
		{#each systems.offering! as o, i (i)}
			{@render which(systems.offering!, i)}
			<OfferingFacts offering={o} {page} />
		{/each}
	{/if}
{/each}
