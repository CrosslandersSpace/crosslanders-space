<script lang="ts">
	import type { Snippet } from 'svelte';
	import { collectionAnchor, listedPath, shopAnchor } from '../contracts/links.ts';
	import type { Word } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import type { BacklinkGroups, RelationGroup } from '../server/read-model/read.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** What names the thing of this page elsewhere, where nothing above says it. The snippets are those of the page. */
	let {
		entity,
		heading,
		pages,
		page
	}: {
		entity: BacklinkGroups;
		heading: Snippet<[RelationGroup<string, unknown>, string]>;
		pages: Snippet<[RelationGroup<string, unknown>, string]>;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const LIMIT = 10;
	type Named = { row: BacklinkGroups['backlinks'][number]['rows'][number]; word: Word; twin: boolean };
	const groups = $derived(
		entity.backlinks.map((group) => {
			const states = [...new Set(group.rows.map((r) => r.state ?? 'confirmed_source'))];
			const words = group.rows.flatMap((row) => {
				const word = page.wordOf(row.ref);
				return word ? [{ row, word }] : [];
			});
			return {
				group,
				/** `twin`: another one here has the same name. */
				named: words.map((w) => ({ ...w, twin: words.filter((o) => o.word.text === w.word.text).length > 1 })),
				/** How sure all of them are: then it is said once. */
				state: states.length === 1 ? states[0]! : null
			};
		})
	);
</script>

{#snippet rows(named: Named[], state: string | null)}
	<ul class="links">
		{#each named as { row, word, twin } (row.ref.id)}
			<li>
				{#if row.page !== null}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by listedPath -->
					<a href={listedPath('I03V', row.page, collectionAnchor(row.ref.id), page.locale)}><WordText {word} {page} /></a>
					{#if word.fallback}<small>[{word.fallback}]</small>{/if}
				{:else}
					<TargetLink target={{ state: 'resolved', ref: row.ref }} {page} />
				{/if}
				{#if twin}{m.systems.numberHere(row.ref.id)}{/if}
				{#if !state && row.state}<ClaimState claim={{ state: row.state, reasons: [] }} {page} />{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if groups.length > 0 || entity.shops.length > 0}<h2>{m.backlinksTitle}</h2>{/if}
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
{#each groups as { group, named, state } (group.key)}
	{@render heading(group, m.backlinks[group.kind])}
	{#if state}<ClaimState block claim={{ state, reasons: [] }} {page} />{/if}
	{#if named.length > 0}
		{@render rows(named.slice(0, LIMIT), state)}
		{#if named.length > LIMIT}
			<!-- Open if somebody asked for this part of the list. -->
			<details open={group.paging.page > 1}>
				<summary>{m.more(named.length - LIMIT)}</summary>
				{@render rows(named.slice(LIMIT), state)}
			</details>
		{/if}
	{/if}
	{#if named.length < group.rows.length}<p>{m.unnamed(group.rows.length - named.length)}</p>{/if}
	{@render pages(group, m.backlinks[group.kind])}
{/each}
