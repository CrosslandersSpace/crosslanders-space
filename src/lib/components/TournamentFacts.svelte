<script lang="ts">
	import type { WebTournament } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `listed`: in the list, where the rewards are only counted. */
	let { record, listed = false, page }: { record: WebTournament; listed?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const item = $derived(record.entry.value);
	const level = $derived(listed ? 'h4' : 'h2');
	const differences = (words: readonly (keyof typeof m.differs)[]) =>
		words.map((w) => m.differs[w]).join(page.m.search.between) || m.noDifference;
	/** What sets this one apart from any of the others. */
	const apart = $derived([...new Set(record.sameTitle.flatMap((s) => s.differsIn))]);
</script>

<svelte:element this={level}>{m.entry}</svelte:element>
{#if item?.kind === 'condition'}
	<p>{page.m.condition}</p>
	<Tags tags={item.tags} {page} />
{:else if item?.kind === 'target'}
	<p><TargetLink target={item.target} {page} /></p>
	<Tags tags={item.tags} {page} />
{:else if item}
	<Slots slots={[item]} {page} />
{/if}
<ClaimState block claim={record.entry} {page} />

<svelte:element this={level}>{m.rewards}</svelte:element>
{#if listed && record.rewards.value}<p>{m.places(record.rewards.value.length)}</p>{/if}
<ClaimState block claim={record.rewards} {page} />
{#if !listed && record.rewards.value}
	{#if !record.rewards.reasons.includes('place_meaning_inferred')}<p>{m.placesInferred}</p>{/if}
	<p>{page.m.systems.rawNote}</p>
	{#each record.rewards.value as place, i (i)}
		<h3>{m.placeKind[place.placeKind](place.number)}</h3>
		{#if place.rewards === null}
			<p class="unknown">{m.rewardsNotFound}</p>
		{:else}
			<Slots slots={place.rewards} raw {page} />
		{/if}
	{/each}
{/if}

{#if listed && record.sameTitle.length > 0}
	<p>{m.number(record.id)}. {m.sameTitleCount(record.sameTitle.length)} {differences(apart)}</p>
{:else if record.sameTitle.length > 0}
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
