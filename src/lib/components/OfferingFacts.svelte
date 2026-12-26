<script lang="ts">
	import type { Offering } from '../contracts/systems.ts';
	import { PREFERENCES } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import CostOptions from './CostOptions.svelte';
	import Matches from './Matches.svelte';
	import Slots from './Slots.svelte';

	let { offering: o, page }: { offering: Offering[number]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const stated = $derived(o.suitability?.value?.preferences ?? []);
	const groups = $derived([
		...PREFERENCES.map((word) => ({
			title: page.m.preference[word],
			targets: stated.filter((p) => p.preferences.includes(word)).map((p) => p.recipient)
		})),
		{ title: m.noPreference, targets: stated.filter((p) => p.preferences.length === 0).map((p) => p.recipient) }
	]);
</script>

<h3>{m.recipients}</h3>
<ClaimState block claim={o.recipients} {page} />
{#if o.recipients.value}
	<p>
		{m.kinds}: {o.recipients.value.kinds.map((k) => m.recipientKinds[k]).join(', ') || page.m.gap.not_given}
	</p>
	{#if o.recipients.value.recipients.length > 0}<Matches targets={o.recipients.value.recipients} {page} />{/if}
{/if}
{#if o.suitability}
	<h3>{m.suitability}</h3>
	<ClaimState block claim={o.suitability} {page} />
	{#if o.suitability.value}
		{#if o.suitability.value.minLevel !== null}<p>{m.minLevel(o.suitability.value.minLevel)}</p>{/if}
		{#if o.suitability.value.maxLevel !== null}<p>{m.maxLevel(o.suitability.value.maxLevel)}</p>{/if}
		{#each groups as { title, targets } (title)}
			{#if targets.length > 0}
				<h4>{title}</h4>
				<Matches {targets} {page} />
			{/if}
		{/each}
	{/if}
{/if}
{#if o.cost}
	<h3>{m.offeringCost}</h3>
	<ClaimState block claim={o.cost} {page} />
	{#if o.cost.value}<CostOptions options={o.cost.value} {page} />{/if}
{/if}
{#if o.contribution}
	<h3>{m.contribution}</h3>
	<ClaimState block claim={o.contribution} {page} />
	{#if o.contribution.value}
		{#if o.contribution.value.amount !== null}<p>{m.amount(o.contribution.value.amount)}</p>{/if}
		{#if o.contribution.value.rewards}
			<h4>{page.m.rewards}</h4>
			<p>{m.rawNote}</p>
			<Slots slots={o.contribution.value.rewards} raw {page} />
		{/if}
	{/if}
{/if}
