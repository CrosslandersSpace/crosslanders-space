<script lang="ts">
	import { legendOf } from '../claims.ts';
	import { progressionAnchor } from '../contracts/links.ts';
	import type { Target } from '../contracts/web.ts';
	import { isUnplaced, rewardsOf } from '../progressions.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ShownProgression } from '../server/read-model/read.ts';
	import ClaimState from './ClaimState.svelte';
	import Fold from './Fold.svelte';
	import GameText from './GameText.svelte';
	import PersonGifts from './PersonGifts.svelte';
	import Progression from './Progression.svelte';
	import ProgressionNotes from './ProgressionNotes.svelte';

	/** Festivals: how long one is, and what its levels give, as pictures. All else that the files have of one is folded below it. */
	let { progressions, small, page }: { progressions: ShownProgression[]; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.places.activities);
	const festivals = $derived(progressions.filter((r) => !isUnplaced(r)));
	/** Nothing says what these belong to. */
	const others = $derived(progressions.filter(isUnplaced));
	const said = $derived(legendOf(progressions.map((r) => r.festival?.period)));
	/** The numbers of the rewards are raw ones, so the tiles have none: they stand with the levels below. */
	const thingsOf = (r: ShownProgression) =>
		r.levels.flatMap((l) => (rewardsOf(r, l) ?? []).flatMap((s) => (s.kind === 'target' ? [{ target: s.target satisfies Target, line: `${m.level} ${l.level}` }] : [])));
</script>

<ProgressionNotes {progressions} listed {said} {page} />
{#each festivals as r, i (r.id)}
	<details class="festival" open={i === 0}>
		<summary>
			<h2><GameText word={page.nameOf(r) === null ? null : page.wordOf(r)} otherwise={m.progressionKinds[r.progressionKind]} {page} />{#if page.nameOf(r) === null}{` ${m.systems.numberHere(r.id)}`}{/if}</h2>
			{#if r.festival?.period?.value}<span class="days">{[...new Set(r.festival.period.value.map((d) => m.recorded.days(d.days)))].join(' / ')} <ClaimState claim={r.festival.period} {said} {page} /></span>{/if}
		</summary>
		<!-- A link that leads here opens it. -->
		<div id={progressionAnchor(r.id)}>
			{#if thingsOf(r).length > 0}
				<h3 class="raw">{m.rewards}</h3>
				<PersonGifts things={thingsOf(r)} {small} {page} />
			{/if}
			<Fold title={p.levels}><Progression progression={r} listed anchored={false} {said} {page} /></Fold>
		</div>
	</details>
{/each}
{#if others.length > 0}
	<h2>{p.unplaced}</h2>
	{#each others as r (r.id)}
		<details class="festival">
			<summary><h3><GameText word={page.nameOf(r) === null ? null : page.wordOf(r)} otherwise={m.progressionKinds[r.progressionKind]} {page} />{#if page.nameOf(r) === null}{` ${m.systems.numberHere(r.id)}`}{/if}</h3></summary>
			<div id={progressionAnchor(r.id)}><Progression progression={r} listed anchored={false} {said} {page} /></div>
		</details>
	{/each}
{/if}

<style>
	.festival {
		margin-block: 0.4rem;
		padding: 0 0.9rem;
		border-radius: 0.9rem;
		background: color-mix(in srgb, var(--button) 45%, transparent);
	}
	summary {
		min-height: 2.75rem;
		padding-block: 0.6rem;
		cursor: pointer;
	}
	summary :is(h2, h3) {
		display: inline;
		font-size: 1.05rem;
	}
	.days {
		margin-inline-start: 0.6rem;
		padding: 0.15rem 0.7rem;
		border-radius: 1rem;
		font-size: 0.8125rem;
		background: var(--button);
	}
	h2 {
		margin: 1rem 0 0.35rem;
		font-size: 1rem;
	}
</style>
