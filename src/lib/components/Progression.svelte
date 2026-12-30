<script lang="ts">
	import { legendOf, type Sureness } from '../claims.ts';
	import { progressionAnchor } from '../contracts/links.ts';
	import type { Target, WebProgression } from '../contracts/web.ts';
	import { isUnplaced, pointsUpTo, rewardsOf } from '../progressions.ts';
	import { levelPart, sameOnAllLevels } from '../gaps.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import type { FestivalQuest } from '../server/read-model/source.ts';
	import Aside from './Aside.svelte';
	import BeaconStates from './BeaconStates.svelte';
	import BuildingLimits from './BuildingLimits.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import FestivalQuests from './FestivalQuests.svelte';
	import NamingRows from './NamingRows.svelte';
	import RecordText from './RecordText.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import Slots from './Slots.svelte';
	import StateTexts from './StateTexts.svelte';
	import TargetLink from './TargetLink.svelte';
	import UnlockName from './UnlockName.svelte';
	import WordText from './WordText.svelte';

	/** `listed`: on a page for one kind, where only what has no known kind needs to say so. `note`: what its list has not said. `closed`: many levels wait to be opened. `said`: what its list has explained. `anchored`: links lead to its heading, if nothing around it takes them. `limits`: how much one can place stands here and not around it. */
	let {
		progression,
		listed = false,
		note = null,
		closed = false,
		said = [],
		anchored = true,
		limits = true,
		page
	}: { progression: WebProgression & { aims?: Target[]; festivalQuests?: FestivalQuest[] }; listed?: boolean; note?: string | null; closed?: boolean; said?: Sureness[]; anchored?: boolean; limits?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const word = $derived(page.nameOf(progression) === null ? null : page.wordOf(progression));
	const OPEN_LIMIT = 5;
	const festival = $derived(progression.festival);
	const festivalQuests = $derived((progression.festivalQuests ?? []).map(({ ref, state, giver }) => ({ ref, giver, state: state ?? 'confirmed_source', reasons: [] })));
	const aims = $derived((progression.aims ?? []).flatMap((t) => (t.state === 'resolved' ? [{ ref: t.ref }] : [])));
	/** Who is the person of the progression already is not said again. */
	const holders = $derived((progression.holders ?? []).filter((h) => JSON.stringify(h) !== JSON.stringify(progression.character)));
	const knownHolders = $derived(holders.filter((h) => h.state === 'resolved'));
	/** Several levels of one progression can have the same name. */
	const repeated = (level: number) => {
		const name = textOf('name', level)?.text;
		return name !== undefined && progression.levels.filter((l) => textOf('name', l.level)?.text === name).length > 1;
	};
	/** On the page of a person, where somebody plans the way through all levels. */
	const sums = $derived(listed ? null : pointsUpTo(progression.levels));
	/** No level has one: that is said once. */
	const noSum = $derived(sums !== null && sums.length > 2 && sums.every((s) => s === null));
	const textOf = (field: 'name' | 'title', level: number) => page.textOf(progression, field, levelPart(level));
	const together = $derived(sameOnAllLevels(progression, page));
	const isDescribed = (level: number) =>
		page.textOf(progression, 'description', levelPart(level)) !== null || page.templateOf(progression, 'description', levelPart(level)) !== null;
</script>

<!-- On a page for its kind a progression needs neither the word for it nor its kind again. -->
<h2 id={anchored ? progressionAnchor(progression.id) : undefined}>
	{#if !listed || !festival}{m.progression}:{/if}
	<GameText {word} otherwise={m.progressionKinds[progression.progressionKind]} {page} />
	{#if listed && !word}{m.systems.numberHere(progression.id)}{/if}
</h2>
{#if !listed || isUnplaced(progression)}<p>{m.questKind}: {m.progressionKinds[progression.progressionKind]}</p>{/if}
{#if progression.character.state !== 'not_given'}
	<p>{m.progressionCharacter}: <TargetLink target={progression.character} {page} /></p>
{/if}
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
{#if festival?.period}
	<p>
		{m.recorded.period}: {#each festival.period.value ?? [] as { days, statedBy }, i (i)}{i > 0 ? ' / ' : ''}{m.recorded.days(days)} ({statedBy.map((s) => m.recorded.statedBy[s]).join(m.search.between)}){/each}
		<ClaimState claim={festival.period} {said} {page} />
	</p>
{/if}
{#if progression.friendLevels}<p>{m.recorded.friendship}: <ClaimState claim={progression.friendLevels} {page} /></p>{/if}
<SeenAnswers facts={seenOf(progression, ['between_players'])} {page} />
{#if note}<Aside words={note} />{/if}
{#if noSum}<Aside words={m.pointsNoSum} />{/if}
{#if progression.levels.some((l) => l.quests.length > 0)}<Aside words={m.questMap.levelNote} />{/if}
<!-- What one asks first: it would stand below all levels. -->
{#if limits && progression.buildingLimits}<BuildingLimits claim={progression.buildingLimits} {page} />{/if}
<!-- What a level says about itself is a text of the game and no condition. -->
{#if together}
	<p class="part">{m.everyLevel}</p>
	<RecordText of={progression} field="description" part={levelPart(progression.levels[0]!.level)} {page} />
{/if}
{#snippet levels()}
	<ul>
		{#each progression.levels as l, i (l.level)}
			<li>
				<strong><GameText word={textOf('name', l.level)} otherwise={`${m.level} ${l.level}`} {page} /></strong>
				{#if l.withheld?.includes('name')}<span class="unknown">({m.gap.no_text})</span>{/if}
				{#if textOf('title', l.level)}– <GameText word={textOf('title', l.level)} {page} />{:else if l.withheld?.includes('title')}– <span class="unknown">{m.gap.unknown}</span>{/if}
				{#if repeated(l.level)}({m.level} {l.level}){/if}
				{#if !together && isDescribed(l.level)}
					<RecordText of={progression} field="description" part={levelPart(l.level)} {page} />
				{:else if l.withheld?.includes('description')}
					<p>{m.description}: <span class="unknown">{m.gap.unknown}</span></p>
				{/if}
				<p>
					{m.systems.levelPoints}: <Digits text={l.points.state === 'given' ? String(l.points.value) : m.gap.unknown} {page} />
					{#if sums && i > 0 && !noSum}
						· <Digits text={sums[i] === null || sums[i] === undefined ? m.pointsUpToUnknown : m.pointsUpTo(String(sums[i]))} {page} />
					{/if}
					{#if rewardsOf(progression, l)}· {m.rewards}:{/if}
				</p>
				{#if rewardsOf(progression, l)}
					<Slots slots={rewardsOf(progression, l) ?? []} raw {page} />
				{/if}
				{#if l.unlocks.length > 0}
					<p>{m.unlocks}:</p>
					<ul class={l.unlocks.some((u) => u.feature) ? undefined : 'links'}>
						{#each l.unlocks as unlock, i (i)}<li><UnlockName {unlock} {page} /></li>{/each}
					</ul>
				{/if}
				{#if l.quests.length > 0}
					<p>{m.questMap.atLevel}:</p>
					<ul class="links">
						{#each l.quests as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
					</ul>
				{/if}
				<SeenAnswers facts={seenOf(progression, ['level_points', 'unlocked']).filter((f) => f.level === l.level)} {page} />
			</li>
		{/each}
	</ul>
{/snippet}
<!-- Its heading stays in view for the links that lead to it. -->
{#if closed && progression.levels.length > OPEN_LIMIT}
	<details>
		<summary>{m.levels(progression.levels.length)}{#if word}<span class="raw">: <WordText {word} {page} /></span>{/if}</summary>
		{@render levels()}
	</details>
{:else}
	{@render levels()}
{/if}
{#if holders.length > 0}
	<p>{m.people.holders}: {#each knownHolders as target, i (i)}{i > 0 ? m.search.between : ''}<TargetLink {target} {page} />{/each}{#if holders.length > knownHolders.length}{knownHolders.length > 0 ? m.search.between : ''}<span class="unknown">{m.people.unknownHolders(holders.length - knownHolders.length)}</span>{/if}</p>
{/if}
{#if festivalQuests.length > 0}
	<h3>{m.backlinks.festival_quest}</h3>
	{#each legendOf(festivalQuests) as claim, i (i)}<ClaimState block {claim} {page} />{/each}
	<Aside words={m.recorded.festivalQuestsNote} />
	<FestivalQuests quests={festivalQuests.map((q) => (legendOf(festivalQuests).some((s) => s.state === q.state) ? { ...q, state: null } : q))} {page} />
{/if}
{#if progression.beaconStates}<BeaconStates claim={progression.beaconStates} {page} />{/if}
{#if progression.stateTexts}<StateTexts claim={progression.stateTexts} {page} />{/if}
{#if aims.length > 0}
	<h3>{m.backlinks.quest}</h3>
	<NamingRows rows={aims} {page} />
{/if}
