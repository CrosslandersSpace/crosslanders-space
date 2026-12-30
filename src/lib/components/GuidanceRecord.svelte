<script lang="ts">
	import type { GuidanceEntity } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import ActivityFacts from './ActivityFacts.svelte';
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
	/** The list that this record is from: a page about one name should not be the end of the way. */
	const list = $derived(
		page.pathOf(record)?.replace(/\/[^/]+$/, { tournament: '?list=tournaments', landmark: '?list=landmarks', tutorial: '?list=tutorials', announcement: '' }[record.type])
	);
</script>

{#snippet activity()}
	{#if 'activity' in record && record.activity}<ActivityFacts activity={record.activity} {messages} {page} />
	{:else if record.type === 'tournament' && record.activity === undefined}
		<p class="unknown">{page.m.questMap.notInRelease(r.activity)}</p>
	{/if}
{/snippet}

<p class="note">{page.m.systems.basis}</p>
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
			{#if record.found.value.guidance.length > 0}
				<p>{r.foundGuidance}: {#each record.found.value.guidance as target, i (i)}{i > 0 ? between : ''}<TargetLink {target} {page} />{/each}</p>
			{/if}
			{#if record.found.value.box}<p>{r.box(record.found.value.box.join(' × '))} <span class="note">{r.boxOpen}</span></p>{/if}
		{/if}
	{/if}
	<SeenAnswers facts={discovered} {page} />
	{#if there.length > 0}
		<h2>{r.facilitiesSeen}</h2>
		<SeenAnswers facts={there} {page} />
	{/if}
	<InferredAnswers facts={record.inferredFromGame} {page} />
	{#if record.found || discovered.length + there.length > 0}<h2>{m.open}</h2>{/if}
	<p class="unknown">{m.notRead([...(record.stands?.length ? [] : [m.location]), ...(record.found ? [] : [m.discovery]), m.facilities].join(between))}</p>
{:else if record.type === 'tournament'}
	<p class="note">{m.tournaments}</p>
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.described} {page} />
	<StatedPeriods periods={record.statedPeriods} {page} />
	<TournamentFacts {record} {page} />
	<InferredAnswers facts={record.inferredFromGame} {page} />
	{@render activity()}
	<h2>{m.open}</h2>
	<p class="unknown">{m.notRead([m.schedule, m.limits, m.playerRequirements].join(between))}</p>
{:else if record.type === 'tutorial'}
	<p class="note">{m.tutorials}</p>
	<p class="note">{m.untitled}</p>
	<p class="note">{m.button}</p>
	<h2>{m.texts}</h2>
	<TutorialTexts {record} {page} />
	{@render activity()}
	<!-- That a hint cannot be told from a description is said with the texts already. -->
	{#if record.hint.reasons.join() !== record.texts.reasons.join()}
		<h2>{m.hint}</h2>
		<ClaimState block claim={record.hint} {page} />
	{/if}
	<h2>{m.conditions}</h2>
	{#if record.conditions.value && record.conditions.value !== 'given_not_understood'}<p>{m.conditionsRead[record.conditions.value]}</p>{/if}
	<ClaimState block claim={record.conditions} {page} />
	<p class="unknown">{page.m.systems.silent([m.playerGroup, ...(record.feature ? [m.feature] : [])].join(between))}</p>
{:else}
	<!-- This says also what is open about region, period and whether it is shown now. -->
	<p class="note">{m.announcements}</p>
	{#if record.region === 'not_read' || record.period === 'not_read'}<p class="unknown">{m.numberNotRead}</p>{/if}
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
{#if list}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<p class="links"><a href={list}>{m.all[record.type]}</a></p>
{/if}
