<script lang="ts">
	import { mergeRarities, type Sureness } from '../claims.ts';
	import type { ItemSystems, Resource } from '../contracts/systems.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import ItemSystemsFacts from './ItemSystems.svelte';
	import Labels from './Labels.svelte';
	import TargetLink from './TargetLink.svelte';
	import ToolSteps from './ToolSteps.svelte';

	/**
	 * One entry of a long list: its name and what sets it apart from the others, in few lines. What is
	 * the same for all is said above the list. `twin`: another entry has the same name.
	 */
	let {
		of,
		systems = {},
		said,
		twin = false,
		page
	}: { of: EntityRef; systems?: ItemSystems; said: Sureness[]; twin?: boolean; page: PageContext } = $props();
	const READ: Sureness = { state: 'confirmed_source', reasons: [] };
	const m = $derived(page.m.systems);
	const resource = $derived(mergeRarities(systems.resource ?? []).resource);
	/** What is known of a resource, in one line, with the classes of one group together. */
	const factsOf = (r: Resource[number]) => [
		...[...Map.groupBy(r.classes.value ?? [], (c) => c.group)].map(([group, labels]) => ({ title: m.groups[group], labels, claim: READ })),
		...(r.classes.state === 'confirmed_source' ? [] : [{ title: m.groups.unknown, labels: null, claim: r.classes }]),
		...[{ title: m.season, claim: r.season }, { title: m.rarity, claim: r.rarity }].flatMap(({ title, claim }) =>
			claim ? [{ title, labels: claim.value, claim }] : []
		)
	];
</script>

<li>
	<div>
		<TargetLink target={{ state: 'resolved', ref: of }} {page} />
		<!-- Several entries that are not named, or that have the same name, would look like one. -->
		{#if page.wordOf(of) === null && page.pathOf(of)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
			<a href={page.pathOf(of)}>{m.numberHere(of.id)}</a>
		{:else if twin || page.wordOf(of) === null}<span class="unknown">{m.numberHere(of.id)}</span>{/if}
		{#each resource as r, i (i)}
			<div class="line">
				{#if resource.length > 1}{m.variant(i + 1)}:{/if}
				{#each factsOf(r) as { title, labels, claim }, j (j)}
					{j > 0 ? ' · ' : ''}{title}:
					{#if labels}<Labels {labels} {page} />{/if}
					<ClaimState {claim} {said} {page} />
				{/each}
			</div>
		{/each}
		{#each systems.harvestSource ?? [] as h, i (i)}
			<p>
				{#if systems.harvestSource!.length > 1}{m.variant(i + 1)}:{/if}
				{m.tool}:
				{#if h.tool.value}<TargetLink target={h.tool.value} {page} />{/if}
				<ClaimState claim={h.tool} {said} {page} />
			</p>
			<ToolSteps steps={h.steps ?? []} {page} />
		{/each}
		{#if systems.emote || systems.mount}<ItemSystemsFacts systems={systems.emote ? { emote: systems.emote } : { mount: systems.mount }} listed {said} {page} />{/if}
	</div>
</li>
