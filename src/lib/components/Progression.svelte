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
	/** Several levels of one progression can have the same name. */
	const repeated = (level: number) => {
		const name = textOf('name', level)?.text;
		return name !== undefined && progression.levels.filter((l) => textOf('name', l.level)?.text === name).length > 1;
	};
	const textOf = (field: 'name' | 'title', level: number) =>
		page.textOf(progression, field, { kind: 'level', position: level });
</script>

<!-- On a page for its kind a progression needs neither the word for it nor its kind again. -->
<h2 id={progressionAnchor(progression.id)}>
	{#if !listed || !festival}{m.progression}:{/if}
	<GameText word={page.wordOf(progression)} otherwise={m.progressionKinds[progression.progressionKind]} {page} />
</h2>
{#if !listed || unplaced}<p>{m.questKind}: {m.progressionKinds[progression.progressionKind]}</p>{/if}
{#if progression.character.state !== 'not_given'}
	<p>{m.progressionCharacter}: <TargetLink target={progression.character} {page} /></p>
{/if}
{#if unplaced}<p class="note">{m.unplaced}</p>{/if}
{#if festival}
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
<p class="note">
	{[festival ? m.systems.festivalNote : '', m.pointsNote, progression.levels.some(rewardsOf) ? m.systems.rawNote : '']
		.filter((w) => w !== '')
		.join(m.systems.space)}
</p>
<ul>
	{#each progression.levels as l (l.level)}
		<li>
			<strong><GameText word={textOf('name', l.level)} otherwise={`${m.level} ${l.level}`} {page} /></strong>
			{#if textOf('title', l.level)}– <GameText word={textOf('title', l.level)} {page} />{/if}
			{#if repeated(l.level)}({m.level} {l.level}){/if}
			<p>
				{m.systems.levelPoints}: {l.points.state === 'given' ? l.points.value : m.unknown}
				{#if rewardsOf(l)}· {m.rewards}:{/if}
			</p>
			{#if rewardsOf(l)}
				<Slots slots={rewardsOf(l) ?? []} raw {page} />
			{/if}
			{#each [{ title: m.unlocks, targets: l.unlocks }, { title: m.quests, targets: l.quests }] as group (group.title)}
				{#if group.targets.length > 0}
					<p>{group.title}:</p>
					<ul class="links">
						{#each group.targets as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
					</ul>
				{/if}
			{/each}
		</li>
	{/each}
</ul>
