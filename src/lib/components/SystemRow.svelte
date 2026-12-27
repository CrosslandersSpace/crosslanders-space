<script lang="ts">
	import { mergeRarities, type Sureness } from '../claims.ts';
	import type { ItemSystems, Resource } from '../contracts/systems.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { OfferingRow } from '../server/read-model/systems.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import ItemSystemsFacts from './ItemSystems.svelte';
	import Labels from './Labels.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * One entry of a long list: its name and what sets it apart from the others, in few lines. What is
	 * the same for all is said above the list. `twin`: another entry has the same name.
	 */
	let {
		of,
		systems = {},
		offering = [],
		said,
		twin = false,
		page
	}: { of: EntityRef; systems?: ItemSystems; offering?: OfferingRow[]; said: Sureness[]; twin?: boolean; page: PageContext } = $props();
	const READ: Sureness = { state: 'confirmed_source', reasons: [] };
	const m = $derived(page.m.systems);
	const resource = $derived(mergeRarities(systems.resource ?? []).resource);
	/** What is known of a resource, in one line. Classes without a name are said once for each group. */
	const factsOf = (r: Resource[number]) => [
		...(r.classes.value ?? [])
			.filter((c, i, all) => 'text' in page.labelOf(c) || all.findIndex((o) => o.group === c.group && !('text' in page.labelOf(o))) === i)
			.map((c) => ({ title: m.groups[c.group], labels: [c], claim: READ })),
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
			<p>
				{#if resource.length > 1}{m.variant(i + 1)}:{/if}
				{#each factsOf(r) as { title, labels, claim }, j (j)}
					{j > 0 ? ' · ' : ''}{title}:
					{#if labels}<Labels {labels} {page} />{/if}
					<ClaimState {claim} {said} {page} />
				{/each}
			</p>
		{/each}
		{#each systems.harvestSource ?? [] as h, i (i)}
			<p>
				{#if systems.harvestSource!.length > 1}{m.variant(i + 1)}:{/if}
				{m.tool}:
				{#if h.tool.value}<TargetLink target={h.tool.value} {page} />{/if}
				<ClaimState claim={h.tool} {said} {page} />
			</p>
		{/each}
		{#if systems.emote || systems.mount}<ItemSystemsFacts systems={systems.emote ? { emote: systems.emote } : { mount: systems.mount }} listed {said} {page} />{/if}
		{#each offering as o, i (i)}
			{#if offering.length > 1}<p>{m.variant(i + 1)}:</p>{/if}
			<p>
				{#if o.recipients.value}
					{[
						o.recipients.value.kinds.map((k) => m.recipientKinds[k]).join(page.m.search.between),
						o.recipients.value.count > 0 ? m.recipientCount(o.recipients.value.count) : '',
						o.recipients.value.stated ? m.statedFor[o.recipients.value.stated.who](o.recipients.value.stated.level) : ''
					]
						.filter((w) => w !== '')
						.join(' · ') || page.m.gap.not_given}
				{:else}{m.recipients}:{/if}
				<ClaimState claim={o.recipients} {said} {page} />
				{#if o.suitability?.value && o.suitability.value.minLevel !== null}· {m.minLevel(o.suitability.value.minLevel)}{/if}
				{#if o.suitability?.value && o.suitability.value.maxLevel !== null}· {m.maxLevel(o.suitability.value.maxLevel)}{/if}
				{#if o.suitability && o.suitability.state !== 'not_observed'}<ClaimState claim={o.suitability} {said} {page} />{/if}
			</p>
			{#if o.contribution?.value}
				<p>
					{m.contribution}:
					{#if o.contribution.value.amount !== null}<Digits text={String(o.contribution.value.amount)} {page} />{/if}
					<ClaimState claim={o.contribution} {said} {page} />
				</p>
				{#if o.contribution.value.rewards}<Slots slots={o.contribution.value.rewards} raw {page} />{/if}
			{/if}
		{/each}
	</div>
</li>
