<script lang="ts">
	import { progressionAnchor } from '../contracts/links.ts';
	import type { LabelRef } from '../contracts/web.ts';
	import { levelPart, sameOnAllLevels } from '../gaps.ts';
	import { spoken } from '../hints.ts';
	import { tileBreaks } from '../languages/breaks.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ShownProgression } from '../server/read-model/read.ts';
	import BuildingLimits from './BuildingLimits.svelte';
	import Digits from './Digits.svelte';
	import Fold from './Fold.svelte';
	import GameText from './GameText.svelte';
	import Progression from './Progression.svelte';
	import ProgressionNotes from './ProgressionNotes.svelte';

	/** The levels of a home: what the game says once for all of them, what each brings and takes, and how many things there can be. All else is folded. */
	let { progression, page }: { progression: ShownProgression; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.places.home);
	const textOf = (field: 'name' | 'title' | 'description', level: number) => page.textOf(progression, field, levelPart(level));
	const about = $derived(progression.levels[0] && sameOnAllLevels(progression, page) ? textOf('description', progression.levels[0].level) : null);
	/** A mark without a name says nothing to a player. */
	const wordOf = (label: LabelRef) => {
		if ('label' in label && label.state === 'no_text') return [];
		const word = page.labelOf(label);
		return 'text' in word ? [spoken(word)] : [];
	};
	/** Limits that grow, if the game has a word for what they count. The others stand below with all the rest. */
	const limits = $derived(
		(progression.buildingLimits?.value?.limits ?? []).flatMap((l) => {
			const words = (l.tags ?? []).filter((t) => t.role === 'all').flatMap(wordOf);
			return words.length > 0 && l.levels.length > 1 ? [{ words: words.join(m.search.between), levels: l.levels }] : [];
		})
	);
	const numberAt = (levels: { from: number; number: number }[], level: number) => levels.filter((l) => l.from <= level).at(-1)?.number ?? null;
	const rows = $derived(
		progression.levels
			.map((l) => ({ level: l.level, word: textOf('title', l.level), points: l.points.state === 'given' ? l.points.value : null, numbers: limits.map((g) => numberAt(g.levels, l.level)) }))
			.filter((r) => r.word || r.points !== null || r.numbers.some((n) => n !== null))
	);
</script>

<ProgressionNotes progressions={[progression]} listed said={[]} {page} />
<div id={progressionAnchor(progression.id)}>
	{#if about}<p><GameText word={about} {page} /></p>{/if}
	{#if rows.length > 0}
		<div class="table">
			<table>
				<thead>
					<tr>
						<th scope="col">{m.level}</th><th scope="col">{p.brings}</th><th scope="col">{m.systems.levelPoints}</th>
						{#each limits as { words }, i (i)}<th scope="col">{tileBreaks(limits.length > 1 ? `${p.fits} (${words})` : p.fits, page.locale)}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as { level, word, points, numbers } (level)}
						<tr>
							<th scope="row">{level}</th>
							<td>{#if word}<GameText {word} {page} />{/if}</td>
							<td>{#if points !== null}<Digits text={String(points)} {page} />{/if}</td>
							{#each numbers as n, i (i)}<td>{#if n !== null}<Digits text={String(n)} {page} />{/if}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
{#if progression.buildingLimits}<BuildingLimits claim={progression.buildingLimits} {page} />{/if}
<Fold title={m.places.activities.levels}><Progression {progression} listed limits={false} anchored={false} {page} /></Fold>

<style>
	.table {
		overflow-x: auto;
	}
	table {
		width: 100%;
		max-width: 48rem;
		border-collapse: collapse;
		font-size: 0.9375rem;
	}
	:is(th, td) {
		padding: 0.35rem 0.5rem 0.35rem 0;
		/* Every column is as wide as its longest word. */
		overflow-wrap: break-word;
		text-align: start;
		border-block-end: 1px solid var(--line);
	}
	/* A number stays in one piece. Only what a level brings may break. */
	tbody :is(th, td:not(:nth-child(2))) {
		white-space: nowrap;
	}
	thead th {
		font-size: 0.8125rem;
	}
	/* All columns fit beside each other on a phone. */
	@media (max-width: 30rem) {
		:is(th, td) {
			padding-inline-end: 0.25rem;
		}
		td {
			font-size: 0.875rem;
		}
		thead th {
			font-size: 0.75rem;
		}
	}
</style>
