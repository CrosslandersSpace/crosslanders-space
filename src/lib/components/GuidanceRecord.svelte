<script lang="ts">
	import type { GuidanceEntity } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';
	import TournamentFacts from './TournamentFacts.svelte';
	import TutorialTexts from './TutorialTexts.svelte';

	/** The page of a landmark, a tournament, a tutorial or an announcement. */
	let { record, page }: { record: GuidanceEntity; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const between = $derived(page.m.search.between);
	/** The list that this record is from: a page about one name should not be the end of the way. */
	const list = $derived(
		page.pathOf(record)?.replace(/\/[^/]+$/, record.type === 'tournament' ? '?list=tournaments' : '')
	);
</script>

<p class="note">{page.m.systems.basis}</p>
{#if 'nameState' in record && record.nameState !== 'confirmed_source'}
	<p>{page.m.systems.name}: <ClaimState claim={{ state: record.nameState, reasons: [] }} {page} /></p>
{/if}
{#if record.type === 'landmark'}
	<p class="unknown">{m.notRead([m.location, m.discovery, m.facilities].join(between))}</p>
{:else if record.type === 'tournament'}
	<p class="note">{m.tournaments}</p>
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.described} {page} />
	<TournamentFacts {record} {page} />
	<h2>{m.open}</h2>
	<p class="unknown">{m.notRead([m.schedule, m.limits, m.playerRequirements].join(between))}</p>
{:else if record.type === 'tutorial'}
	<p class="note">{m.tutorials}</p>
	<p class="note">{m.untitled}</p>
	<p class="note">{m.button}</p>
	<h2>{m.texts}</h2>
	<TutorialTexts {record} {page} />
	<!-- That a hint cannot be told from a description is said with the texts already. -->
	{#if record.hint.reasons.join() !== record.texts.reasons.join()}
		<h2>{m.hint}</h2>
		<ClaimState block claim={record.hint} {page} />
	{/if}
	<h2>{m.conditions}</h2>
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
{/if}
{#if list}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<p class="links"><a href={list}>{m.all[record.type]}</a></p>
{/if}
