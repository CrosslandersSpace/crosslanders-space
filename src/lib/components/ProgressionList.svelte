<script lang="ts">
	import { legendOf } from '../claims.ts';
	import { progressionAnchor } from '../contracts/links.ts';
	import type { Target, WebProgression } from '../contracts/web.ts';
	import { hasGaps, levelTexts } from '../gaps.ts';
	import { isUnplaced, rewardsOf } from '../progressions.ts';
	import type { PageContext } from '../page-context.ts';
	import type { FestivalQuest } from '../server/read-model/source.ts';
	import Aside from './Aside.svelte';
	import GameText from './GameText.svelte';
	import Legend from './Legend.svelte';
	import Progression from './Progression.svelte';

	/** `listed`: on a page for one kind. What holds for all of them is said once, above them. */
	let {
		progressions,
		listed = false,
		page
	}: { progressions: (WebProgression & { aims?: Target[]; festivalQuests?: FestivalQuest[] })[]; listed?: boolean; page: PageContext } = $props();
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
	const said = $derived(listed ? legendOf(progressions.map((p) => p.festival?.period)) : []);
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

{#if listed && progressions.length > 1}
	<nav aria-label={m.systems.onThisPage}>
		<ul>
			{#each progressions as p (p.id)}
				<li>
					<a href="#{progressionAnchor(p.id)}">
						<GameText word={page.nameOf(p) === null ? null : page.wordOf(p)} otherwise={m.progressionKinds[p.progressionKind]} {page} />
						{#if page.nameOf(p) === null}{m.systems.numberHere(p.id)}{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}
<!-- The ways to them come first: what holds for all of them is long. -->
{#if listed && notes}<Aside words={notes} />{/if}
{#each said as claim, i (i)}<Legend titles={[m.recorded.period]} {claim} {page} />{/each}
{#each progressions as progression, i (progression.id)}
	<Progression {progression} {listed} closed={listed && progressions.length > 1} note={!listed && i === 0 ? notes : null} {said} {page} />
{/each}
