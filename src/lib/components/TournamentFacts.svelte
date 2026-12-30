<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import type { WebTournament } from '../contracts/guidance.ts';
	import { conditionWords } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GroupOf from './GroupOf.svelte';
	import Labels from './Labels.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';

	/** `listed`: in the list, where the rewards are only counted. `said`: what the list explains above. */
	let {
		record,
		listed = false,
		said = [],
		page
	}: { record: WebTournament; listed?: boolean; said?: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const item = $derived(record.entry.value);
	const differences = (words: readonly (keyof typeof m.differs)[]) =>
		words.map((w) => m.differs[w]).join(page.m.search.between) || m.noDifference;
	/** What sets this one apart from any of the others. */
	const apart = $derived([...new Set(record.sameTitle.flatMap((s) => s.differsIn))]);
</script>

<!-- How the conditions combine is not known, so a single one is not called "all of". -->
{#snippet entry()}
	{#if item?.kind === 'condition' && (item.matches?.length || conditionWords(item, page))}
		<GroupOf slot={item} {page} />
	{:else if item?.kind === 'condition' && item.tags?.length === 1}
		<div class="line">{page.m.condition}: <Labels labels={item.tags} conditions {page} /></div>
	{:else if item?.kind === 'condition'}
		<p>{page.m.condition}</p>
		<Tags tags={item.tags} {page} />
	{:else if item?.kind === 'target'}
		<p><TargetLink target={item.target} {page} /></p>
		<Tags tags={item.tags} {page} />
	{:else if item}
		<Things slots={[item]} {page} />
	{/if}
{/snippet}

{#if listed}
	{#if record.sameTitle.length > 0}
		<Aside words="{m.sameTitleCount(record.sameTitle.length)} {differences(apart)}" about="{page.spokenOf(record) ?? ''} {m.number(record.id)}" />
	{/if}
	<p class="part">{m.entry} <ClaimState claim={record.entry} {said} {page} /></p>
	{@render entry()}
	<p>
		{#if record.rewards.value}{m.places(record.rewards.value.length)}{:else}{m.rewards}:{/if}
		<ClaimState claim={record.rewards} {said} {page} />
	</p>
{:else}
	<h2>{m.entry}</h2>
	{@render entry()}
	{#if record.entryChecks}
		<p class="part">{m.checks}</p>
		<ul>
			<li><Digits text={m.checkStart(m.length(record.entryChecks.lengthSeconds))} {page} /></li>
			<li>{m.checkBetter[record.entryChecks.better]}</li>
		</ul>
		<p class="note">{m.checksNote}</p>
	{:else if record.entryChecks === null}
		<p class="unknown">{m.checksNotRead}</p>
	{:else}
		<p class="unknown">{page.m.questMap.notInRelease(m.checksTitle)}</p>
	{/if}
	<ClaimState block claim={record.entry} {page} />
	<h2>{m.rewards}</h2>
	<ClaimState block claim={record.rewards} {page} />
	{#if record.rewards.value}
		{#if !record.rewards.reasons.includes('place_meaning_inferred')}<p>{m.placesInferred}</p>{/if}
		<p class="note">{page.m.systems.rawNote}</p>
		{#each record.rewards.value as place, i (i)}
			<h3>{m.placeKind[place.placeKind](place.number)}</h3>
			{#if place.rewards === null}
				<p class="unknown">{m.rewardsNotFound}</p>
			{:else}
				<Slots slots={place.rewards} raw {page}>
					{#snippet after(entry)}<SeenAnswers facts={seenOf(record, ['awarded_quantity'], [i, entry])} {page} />{/snippet}
				</Slots>
			{/if}
		{/each}
	{/if}
	{#if record.sameTitle.length > 0}
		<h2>{m.sameTitle}</h2>
		<p>{m.number(record.id)}</p>
		<ul>
			{#each record.sameTitle as other, i (i)}
				<li>
					<TargetLink target={other.target} {page} />
					{#if other.target.state === 'resolved'}({m.number(other.target.ref.id)}){/if} –
					{#if other.differsIn.length > 0}{m.differsIn}{/if}
					{differences(other.differsIn)}
				</li>
			{/each}
		</ul>
	{/if}
{/if}
