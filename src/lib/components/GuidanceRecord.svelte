<script lang="ts">
	import type { GuidanceEntity } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import ActivityFacts from './ActivityFacts.svelte';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';
	import GameText from './GameText.svelte';
	import InferredAnswers from './InferredAnswers.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import TargetLink from './TargetLink.svelte';
	import StandingThere from './StandingThere.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TournamentFacts from './TournamentFacts.svelte';
	import TutorialTexts from './TutorialTexts.svelte';
	import WhereLine from './WhereLine.svelte';

	/** The page of a landmark, a tournament, a tutorial or an announcement. */
	let { record, page }: { record: GuidanceEntity; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const r = $derived(page.m.recorded);
	const between = $derived(page.m.search.between);
	const messages = $derived(record.type === 'tutorial' ? (record.texts.value ?? []).reduce((n, s) => n + s.messages.length, 0) : 0);
	const discovered = $derived(record.type === 'landmark' ? seenOf(record, ['discovered_by']) : []);
	const there = $derived(record.type === 'landmark' ? seenOf(record, ['is_there']) : []);
</script>

{#snippet activity()}
	{#if 'activity' in record && record.activity}<ActivityFacts activity={record.activity} {messages} {page} />
	{:else if record.type === 'tournament' && record.activity === undefined}
		<Aside words={page.m.questMap.notInRelease(r.activity)} />
	{/if}
{/snippet}

<Aside words={page.m.systems.basis} />
{#if 'nameState' in record && record.nameState !== 'confirmed_source'}
	<p>{page.m.systems.name}: <ClaimState claim={{ state: record.nameState, reasons: [] }} {page} /></p>
{/if}
{#if record.type === 'landmark'}
	<WhereLine stands={record.stands} {page} />
	<StandingThere there={record.standingThere ?? []} {page} />
	{#if record.nameCount && record.nameCount > 1}<p>{r.names(record.nameCount)}</p>{/if}
	{#if record.placeNames && record.placeNames.length > 0}
		<details>
			<summary>{page.m.listed.placeNames} ({record.placeNames.length})</summary>
			<ul>{#each record.placeNames as label, i (i)}<li><GameText word={page.labelOf(label)} {page} /></li>{/each}</ul>
		</details>
	{/if}
	{#if record.found || discovered.length > 0}<h2>{r.found}</h2>{/if}
	{#if record.found}
		<ClaimState block claim={record.found} {page} />
		{#if record.found.value}
			{#if record.found.value.how}<p>{r.foundHow[record.found.value.how]}</p>{/if}
			{#if record.found.value.guidance.length > 0}
				<p>{r.foundGuidance}: {#each record.found.value.guidance as target, i (i)}{i > 0 ? between : ''}<TargetLink {target} {page} />{/each}</p>
			{/if}
			{#if record.found.value.box}<Aside words="{r.box(record.found.value.box.join(' × '))}{record.found.value.boxDiscovers ? '' : ` ${r.boxOpen}`}" />{/if}
		{/if}
	{/if}
	<SeenAnswers facts={discovered} {page} />
	{#if there.length > 0}
		<h2>{r.facilitiesSeen}</h2>
		<SeenAnswers facts={there} {page} />
	{/if}
	<InferredAnswers facts={record.inferredFromGame} {page} />
	<Aside words={m.notRead([...(record.stands?.length ? [] : [m.location]), ...(record.found ? [] : [m.discovery]), m.facilities].join(between))} />
{:else if record.type === 'tournament'}
	<Aside words={m.tournaments} />
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.described} {page} />
	<StatedPeriods periods={record.statedPeriods} {page} />
	<TournamentFacts {record} {page} />
	<InferredAnswers facts={record.inferredFromGame} {page} />
	{@render activity()}
	<Aside words={m.notRead([m.schedule, m.limits, m.playerRequirements].join(between))} />
{:else if record.type === 'tutorial'}
	<Aside words={m.tutorials} />
	<Aside words={m.untitled} />
	<Aside words={m.button} />
	<h2>{m.texts}</h2>
	<TutorialTexts {record} {page} />
	{@render activity()}
	<!-- That a hint cannot be told from a description is said with the texts already. -->
	{#if record.hint.reasons.join() !== record.texts.reasons.join()}
		<h2>{m.hint}</h2>
		<ClaimState block claim={record.hint} {page} />
	{/if}
	<!-- That they were read helps nobody who plays: it stands at the end. -->
	{#if record.conditions.value && record.conditions.value !== 'given_not_understood'}<Aside words={m.conditionsRead[record.conditions.value]} />
	{:else}
		<h2>{m.conditions}</h2>
		<ClaimState block claim={record.conditions} {page} />
	{/if}
	<Aside words={page.m.systems.silent([m.playerGroup, ...(record.feature ? [m.feature] : [])].join(between))} />
{:else}
	<!-- This says also what is open about region, period and whether it is shown now. -->
	<Aside words={m.announcements} />
	{#if record.region === 'not_read' || record.period === 'not_read'}<Aside words={m.numberNotRead} />{/if}
	<ClaimState block claim={record.text} {page} />
	<!-- The title of the page is the title of the announcement, unless that has gaps. -->
	{#if page.wordOf(record)?.ours && record.text.value?.title}<RecordText of={record} field="title" {page} />{/if}
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.text.value?.description ?? false} {page} />
	{#if record.text.value?.button}
		<h2>{m.buttonText}</h2>
		<RecordText of={record} field="button" {page} />
	{/if}
	{@render activity()}
	{#if record.scenario?.value}
		<h2>{page.m.listed.scenario}</h2>
		<p>{page.m.listed.scenarioNote}</p>
		<ClaimState block claim={record.scenario} {page} />
	{/if}
{/if}
