<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import type { WebProgression } from '../contracts/web.ts';
	import { hasGaps, levelTexts } from '../gaps.ts';
	import { isUnplaced, rewardsOf } from '../progressions.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import Legend from './Legend.svelte';

	/** What holds for all progressions of a list. `said`: what several of them have in common. */
	let { progressions, listed = false, said, page }: { progressions: WebProgression[]; listed?: boolean; said: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m);
	/** What this release has no field for, although some of these could have it. */
	const missing = $derived(
		(
			[
				[m.people.holders, progressions.length > 0 && progressions.every((p) => p.holders === undefined)],
				[m.recorded.period, progressions.some((p) => p.festival && p.festival.period === undefined)],
				[m.recorded.beaconStates, progressions.some((p) => p.progressionKind === 'guild' && p.beaconStates === undefined)],
				[m.recorded.friendship, progressions.some((p) => isUnplaced(p) && p.character.state === 'not_given' && p.friendLevels === undefined)]
			] as const
		).flatMap(([title, open]) => (open ? [title] : []))
	);
	const notes = $derived(
		[
			progressions.some((p) => p.festival) ? m.systems.festivalNote : '',
			progressions.some((p) => p.festival?.period) ? m.systems.silent(m.recorded.periodOpen) : '',
			progressions.length > 0 ? m.pointsNote : '',
			progressions.some((p) => p.levels.some((l) => rewardsOf(p, l))) ? m.systems.rawNote : '',
			listed && progressions.some(isUnplaced) ? m.unplaced : '',
			missing.length > 0 ? m.questMap.notInRelease(missing.join(m.search.between)) : '',
			// The page of a person says it above all its texts.
			listed && hasGaps(page, levelTexts(progressions)) ? m.systems.template : ''
		]
			.filter((w) => w !== '')
			.join(m.systems.space)
	);
</script>

{#if notes}<Aside words={notes} />{/if}
{#each said as claim, i (i)}<Legend titles={[m.recorded.period]} {claim} {page} />{/each}
