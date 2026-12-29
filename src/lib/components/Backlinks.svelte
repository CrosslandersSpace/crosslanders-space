<script lang="ts">
	import type { Snippet } from 'svelte';
	import { listedPath, shopAnchor } from '../contracts/links.ts';
	import type { PageContext } from '../page-context.ts';
	import type { BacklinkGroups, RelationGroup } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Fold from './Fold.svelte';
	import NamingRows from './NamingRows.svelte';
	import Tags from './Tags.svelte';

	/** What names the thing of this page elsewhere, where nothing above says it. The snippets are those of the page. */
	let {
		entity,
		heading,
		pages,
		dialogues,
		fold = false,
		page
	}: {
		entity: BacklinkGroups;
		heading: Snippet<[RelationGroup<string, unknown>, string]>;
		pages: Snippet<[RelationGroup<string, unknown>, string]>;
		/** Quests here whose dialogue can be read. */
		dialogues: string[];
		/** Behind its title. */
		fold?: boolean;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const groups = $derived(
		entity.backlinks.map((group) => {
			const states = [...new Set(group.rows.map((r) => r.state ?? 'confirmed_source'))];
			/** How sure all of them are: then it is said once. */
			const state = states.length === 1 ? states[0]! : null;
			const [first] = group.rows;
			/** The condition of all of them, which is then said once too. */
			const shared =
				group.rows.length > 1 && first?.condition?.kind === 'condition' && first.condition.tags?.length &&
				group.rows.every((r) => JSON.stringify(r.condition) === JSON.stringify(first.condition))
					? first.condition.tags
					: null;
			return {
				group,
				state,
				shared,
				rows: group.rows.map((r) => ({ ref: r.ref, state: state ? null : r.state, condition: shared ? null : r.condition, list: r.page, part: r.part })),
				conditions: group.rows.some((r) => r.condition?.kind === 'condition')
			};
		})
	);
</script>

{#snippet all()}
	{#if entity.shops.length > 0}
		<h3>{m.ownShops}</h3>
		<ul class="links">
			{#each entity.shops as shop (shop.position)}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by listedPath -->
					<a href={listedPath('G06', shop.page, shopAnchor(shop.position), page.locale)}><Digits text={m.offers(shop.offers)} {page} /></a>
				</li>
			{/each}
		</ul>
	{/if}
	{#each groups as { group, state, shared, rows, conditions } (group.key)}
		{@render heading(group, m.backlinks[group.kind])}
		{#if state}<ClaimState block claim={{ state, reasons: [] }} {page} />{/if}
		{#if shared}
			<div class="note line">{group.kind === 'building' ? m.buildingsShare : m.recipesShare}<Tags tags={shared} inline {page} /></div>
		{:else if conditions}<Aside words={group.kind === 'building' ? m.buildingConditions : m.recipeConditions} />{/if}
		<NamingRows {rows} open={group.paging.page > 1} dialogues={group.kind === 'speaker' ? dialogues : []} {page} />
		{@render pages(group, m.backlinks[group.kind])}
	{/each}
{/snippet}
{#if groups.length > 0 || entity.shops.length > 0}
	{#if fold}<Fold id="part-named" title={m.backlinksTitle} open={groups.some((g) => g.group.paging.page > 1)}>{@render all()}</Fold>{:else}<h2 id="part-named">{m.backlinksTitle}</h2>{@render all()}{/if}
{/if}
