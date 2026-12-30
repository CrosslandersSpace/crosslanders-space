<script lang="ts">
	import type { GoalEntity } from '../contracts/listed.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';

	/** The page of a shared goal or a bounty. */
	let { record, page }: { record: GoalEntity; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	const counted = $derived(record.type === 'shared_goal' ? record.contribution.value : null);
	const limits = $derived(record.type === 'bounty' ? (record.goal.value?.limits ?? null) : null);
</script>

<Aside words={page.m.systems.basis} />
<Aside words={record.type === 'bounty' ? m.bounties : m.sharedGoals} />
{#if record.nameState !== 'confirmed_source'}
	<p>{page.m.systems.name}: <ClaimState claim={{ state: record.nameState, reasons: [] }} {page} /></p>
{/if}
<h2>{page.m.description}</h2>
<RecordText of={record} field="description" named={record.described} {page} />
{#if record.type === 'bounty'}
	<StatedPeriods periods={record.statedPeriods} {page} />
	<h2>{m.goal}</h2>
	{#if record.goal.value}<p><TargetLink target={record.goal.value.goal} {page} /></p>{/if}
	{#if limits}<p>{m.redeemed}: {limits.perDay === null ? m.anyDay : m.perDay(String(limits.perDay))}</p>{#if limits.second}<p>{m.secondLimit}</p>{/if}{/if}
	<ClaimState block claim={record.goal} {page} />
{:else}
	<h2>{m.contribution}</h2>
	{#if counted}
		<Things slots={[counted.condition]} {page} />
		{#if counted.second}
			<h3>{m.second}</h3>
			<Things slots={[counted.second]} {page} />
			<Aside words={m.secondOpen} />
		{/if}
		{#if counted.expression}<Aside words={m.expressionOpen} />{/if}
	{/if}
	<ClaimState block claim={record.contribution} {page} />
	{#if record.bounties.length > 0}
		<h2>{m.itsBounties}</h2>
		<ul class="links">{#each record.bounties as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}</ul>
	{/if}
{/if}
<h2>{m.rewards}</h2>
<ClaimState block claim={record.rewards} {page} />
{#if record.rewards.value}
	<Aside words={page.m.systems.rawNote} />
	<Things slots={record.rewards.value} {page} />
{/if}
{#if record.type === 'shared_goal' && record.sameName.length > 0}
	<h2>{m.sameName}</h2>
	<ul>
		{#each record.sameName as other, i (i)}
			<li><TargetLink target={other.target} {page} /></li>
		{/each}
	</ul>
	{#if record.sameName.every((o) => o.differsIn.length > 0)}<Aside words={m.numbersDiffer} />{/if}
{/if}
<Aside words="{m.target}: {limits ? m.targetSent : m.targetOpen}" />
<Aside words={page.m.guidance.notRead(m.openTitles)} />
