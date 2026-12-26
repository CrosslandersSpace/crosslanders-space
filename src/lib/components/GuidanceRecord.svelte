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
	const notGiven = $derived(page.m.systems.state.not_observed);
</script>

{#snippet notRead(titles: string[])}
	{#each titles as title (title)}
		<h2>{title}</h2>
		<p class="unknown">{m.notRead}</p>
	{/each}
{/snippet}

<p class="note">{page.m.systems.basis}</p>
{#if 'nameState' in record && record.nameState !== 'confirmed_source'}
	<p>{page.m.systems.name}: <ClaimState claim={{ state: record.nameState, reasons: [] }} {page} /></p>
{/if}
{#if record.type === 'landmark'}
	{@render notRead([m.location, m.discovery, m.facilities])}
{:else if record.type === 'tournament'}
	<p>{m.tournaments}</p>
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.described} {page} />
	<TournamentFacts {record} {page} />
	{@render notRead([m.schedule, m.limits, m.playerRequirements])}
{:else if record.type === 'tutorial'}
	<p>{m.tutorials}</p>
	<p class="note">{m.button}</p>
	<h2>{page.m.systems.sections.tutorials}</h2>
	<TutorialTexts {record} level={3} {page} />
	<h2>{m.hint}</h2>
	<ClaimState block claim={record.hint} {page} />
	<h2>{m.conditions}</h2>
	<ClaimState block claim={record.conditions} {page} />
	<h2>{m.playerGroup}</h2>
	<p class="unknown">{notGiven}</p>
{:else}
	<p>{m.announcements}</p>
	<ClaimState block claim={record.text} {page} />
	<!-- The title of the page is the title of the announcement, unless that has gaps. -->
	{#if page.wordOf(record)?.ours && record.text.value?.title}<RecordText of={record} field="title" {page} />{/if}
	<h2>{page.m.description}</h2>
	<RecordText of={record} field="description" named={record.text.value?.description ?? false} {page} />
	{#if record.text.value?.button}
		<h2>{m.buttonText}</h2>
		<RecordText of={record} field="button" {page} />
	{/if}
	{#each [m.region, m.period, m.currentlyShown] as title (title)}
		<h2>{title}</h2>
		<p class="unknown">{notGiven}</p>
	{/each}
{/if}
