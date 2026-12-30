<script lang="ts">
	import type { GoalEntity } from '../contracts/listed.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';
	import Slots from './Slots.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The page of a shared goal or a bounty. */
	let { record, page }: { record: GoalEntity; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	const section = $derived(record.type === 'bounty' ? 'bounties' : 'shared_goals');
	const counted = $derived(record.type === 'shared_goal' ? record.contribution.value : null);
	const limits = $derived(record.type === 'bounty' ? (record.goal.value?.limits ?? null) : null);
	const list = $derived(page.pathOf(record)?.replace(/\/[^/]+$/, `?list=${section}`));
</script>

<p class="note">{page.m.systems.basis}</p>
<p class="note">{record.type === 'bounty' ? m.bounties : m.sharedGoals}</p>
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
		<Slots slots={[counted.condition]} pictured {page} />
		{#if counted.second}
			<h3>{m.second}</h3>
			<Slots slots={[counted.second]} pictured {page} />
			<p class="unknown">{m.secondOpen}</p>
		{/if}
		{#if counted.expression}<p class="unknown">{m.expressionOpen}</p>{/if}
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
	<p class="note">{page.m.systems.rawNote}</p>
	<Slots slots={record.rewards.value} raw {page} />
{/if}
{#if record.type === 'shared_goal' && record.sameName.length > 0}
	<h2>{m.sameName}</h2>
	<p>{page.m.guidance.number(record.id)}</p>
	<ul>
		{#each record.sameName as other, i (i)}
			<li><TargetLink target={other.target} {page} />{#if other.target.state === 'resolved'}{` ${page.m.systems.numberHere(other.target.ref.id)}`}{/if}</li>
		{/each}
	</ul>
	{#if record.sameName.every((o) => o.differsIn.length > 0)}<p class="unknown">{m.numbersDiffer}</p>{/if}
{/if}
<h2>{page.m.guidance.open}</h2>
<p class="unknown">{m.target}: {limits ? m.targetSent : m.targetOpen}</p>
<p class="unknown">{page.m.guidance.notRead(m.openTitles)}</p>
{#if list}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<p class="links"><a href={list}>{page.m.systems.sections[section]}</a></p>
{/if}
