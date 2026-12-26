<script lang="ts">
	import { progressionAnchor } from '../contracts/links.ts';
	import type { WebProgression } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `listed`: on a page for one kind, where what has no known kind needs a word of explanation. */
	let {
		progression,
		listed = false,
		page
	}: { progression: WebProgression; listed?: boolean; page: PageContext } = $props();
	const unplaced = $derived(listed && !['festival', 'guild', 'house'].includes(progression.progressionKind));
	const m = $derived(page.m);
	const festival = $derived(progression.festival);
	/** The festival states its rewards itself; other progressions have those of their levels. */
	const rewardsOf = (l: WebProgression['levels'][number]) =>
		festival?.rewards?.value?.find((r) => r.level === l.level)?.entries ?? l.rewards;
	const textOf = (field: 'name' | 'title', level: number) =>
		page.textOf(progression, field, { kind: 'level', position: level });
</script>

<h2 id={progressionAnchor(progression.id)}>{m.progression}: <GameText word={page.wordOf(progression)} {page} /></h2>
<p>{m.questKind}: {m.progressionKinds[progression.progressionKind]}</p>
{#if progression.character.state !== 'not_given'}
	<p>{m.progressionCharacter}: <TargetLink target={progression.character} {page} /></p>
{/if}
{#if unplaced}<p class="note">{m.unplaced}</p>{/if}
{#if festival}
	<p class="note">{m.systems.festivalNote}</p>
	{#if festival.nameState !== 'confirmed_source'}
		<p>{m.systems.name}: <ClaimState claim={{ state: festival.nameState, reasons: [] }} {page} /></p>
	{/if}
	{#if festival.levels}
		<p>{m.systems.festivalLevels}: {festival.levels.value ?? ''} <ClaimState claim={festival.levels} {page} /></p>
	{/if}
	{#if festival.rewards}
		{#if festival.rewards.state !== 'confirmed_source'}
			<p>{m.systems.festivalRewards}: <ClaimState claim={festival.rewards} {page} /></p>
		{/if}
	{/if}
{/if}
<p>{m.pointsNote}</p>
{#if progression.levels.some(rewardsOf)}<p>{m.systems.rawNote}</p>{/if}
{#each progression.levels as l (l.level)}
	<section class="card">
		<h3><GameText word={textOf('name', l.level)} otherwise={`${m.level} ${l.level}`} {page} /></h3>
		{#if textOf('title', l.level)}<p><GameText word={textOf('title', l.level)} {page} /></p>{/if}
		<p>{m.points}: {l.points.state === 'given' ? l.points.value : m.unknown}</p>
		{#if rewardsOf(l)}
			<h4>{m.rewards}</h4>
			<Slots slots={rewardsOf(l) ?? []} raw {page} />
		{/if}
		{#each [{ title: m.unlocks, targets: l.unlocks }, { title: m.quests, targets: l.quests }] as group (group.title)}
			{#if group.targets.length > 0}
				<h4>{group.title}</h4>
				<ul class="links">
					{#each group.targets as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
				</ul>
			{/if}
		{/each}
	</section>
{/each}
