<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { OfferingRow, SectionContent } from '../server/read-model/systems.ts';
	import ClaimState from './ClaimState.svelte';
	import GuidanceList from './GuidanceList.svelte';
	import ItemSystems from './ItemSystems.svelte';
	import RoleCard from './RoleCard.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	let { content, page }: { content: SectionContent; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const NOTES = {
		resources: 'resource',
		harvest: 'harvestSource',
		buildings: 'building',
		houses: 'house',
		offerings: 'offering',
		emotes: 'emote',
		roles: null,
		tournaments: null,
		landmarks: null,
		tutorials: null,
		announcements: null
	} as const;
	const levelsOf = ({ suitability }: OfferingRow) => {
		const { minLevel = null, maxLevel = null } = suitability?.value ?? {};
		return [minLevel === null ? '' : m.minLevel(minLevel), maxLevel === null ? '' : m.maxLevel(maxLevel)].join(' ').trim();
	};
	const note = $derived(NOTES[content.section]);
</script>

<h2>{m.sections[content.section]}</h2>
<p class="note">{m.basis}</p>
{#if note}<p>{m.notes[note]}</p>{/if}
{#if 'records' in content}
	<GuidanceList records={content.records} {page} />
{:else if content.section === 'roles'}
	<p>{m.rolePermissionsNote}</p>
	{#each content.roles as role (role.id)}<RoleCard {role} {page} />{/each}
{:else if content.section === 'offerings'}
	{#each content.offerings as o (o.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: o.ref }} {page} /></h3>
			{#each o.variants as v, i (i)}
				{#if o.variants.length > 1}<h4>{m.variant(i + 1)}</h4>{/if}
				<p>
					{#if v.recipients.value}
						{m.kinds}: {v.recipients.value.kinds.map((k) => m.recipientKinds[k]).join(', ') || page.m.gap.not_given}.
						{m.recipientCount(v.recipients.value.count)}
					{:else}{m.recipients}:{/if}
					<ClaimState claim={v.recipients} {page} />
				</p>
				{#if v.suitability && levelsOf(v)}
					<p>{levelsOf(v)} <ClaimState claim={v.suitability} {page} /></p>
				{/if}
				{#if v.contribution?.value}
					<p>
						{m.contribution}: {v.contribution.value.amount === null ? '' : m.amount(v.contribution.value.amount)}
						<ClaimState claim={v.contribution} {page} />
					</p>
					{#if v.contribution.value.rewards}
						<p>{m.rawNote}</p>
						<Slots slots={v.contribution.value.rewards} raw {page} />
					{/if}
				{/if}
			{/each}
		</section>
	{/each}
{:else}
	{#each content.rows as row (row.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: row.ref }} {page} /></h3>
			<ItemSystems systems={row.systems} listed {page} />
		</section>
	{/each}
{/if}
