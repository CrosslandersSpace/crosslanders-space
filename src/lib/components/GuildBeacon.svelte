<script lang="ts">
	import { progressionAnchor } from '../contracts/links.ts';
	import { levelPart, sameOnAllLevels } from '../gaps.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ShownProgression } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import BuildingLimits from './BuildingLimits.svelte';
	import Digits from './Digits.svelte';
	import Fold from './Fold.svelte';
	import GameText from './GameText.svelte';
	import Progression from './Progression.svelte';

	/** The beacon of a waystation: what each charge is called and takes, and what the game says at it. All else that the files have of it is folded. */
	let { progression, page }: { progression: ShownProgression; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.places.guild);
	const textOf = (field: 'name' | 'title' | 'description', level: number) => page.textOf(progression, field, levelPart(level));
	const about = $derived(sameOnAllLevels(progression, page) ? textOf('description', progression.levels[0]!.level) : null);
	const levels = $derived(
		progression.levels
			.map((l) => ({ level: l.level, word: textOf('title', l.level) ?? textOf('name', l.level), points: l.points.state === 'given' ? l.points.value : null }))
			.filter((l) => l.word || l.points !== null)
	);
	const most = $derived(Math.max(1, ...levels.map((l) => l.points ?? 0)));
	/** Each text once, with the charges at which any list has it. */
	const states = $derived(
		(progression.beaconStates?.value ?? []).map(({ title, body, shownIn }) => {
			const at = shownIn.map((s) => s.level);
			return { title, body, from: Math.min(...at), to: Math.max(...at) };
		})
	);
</script>

<div id={progressionAnchor(progression.id)} class="beacon">
	<div>
		{#if about}<p><GameText word={about} {page} /></p>{/if}
		<h2>{p.beacon}</h2>
		<table>
			<thead><tr><th scope="col">{p.charge}</th><th scope="col"><span class="raw">{m.systems.name}</span></th><th scope="col">{p.points}</th></tr></thead>
			<tbody>
				{#each levels as { level, word, points } (level)}
					<tr>
						<th scope="row">{level}</th>
						<td>{#if word}<GameText {word} {page} />{/if}</td>
						<td>{#if points !== null}<svg class="bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width={(points / most) * 100} height="10" /></svg> <Digits text={String(points)} {page} />{/if}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<Aside words={p.pointsNote} />
	</div>
	{#if states.length > 0}
		<div>
			<h2>{p.states}</h2>
			<Aside words={p.statesNote} />
			<ul>
				{#each states as { title, body, from, to }, i (i)}
					<li>
						{#if title}<b><GameText word={page.labelOf(title)} {page} /></b>{/if}
						<small>{p.at(from, to)}</small>
						{#if body}<p><GameText word={page.labelOf(body)} {page} /></p>{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
{#if !progression.beaconStates}<Aside words={m.questMap.notInRelease(m.recorded.beaconStates)} />{/if}
{#if progression.buildingLimits}<BuildingLimits claim={progression.buildingLimits} {page} />{/if}
<Fold title={p.allStates}><Progression {progression} listed limits={false} anchored={false} {page} /></Fold>

<style>
	@media (min-width: 60rem) {
		.beacon {
			display: grid;
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			gap: 2rem;
		}
	}
	h2 {
		margin: 0.75rem 0 0.35rem;
		font-size: 1rem;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9375rem;
	}
	:is(th, td) {
		padding: 0.4rem 0.5rem;
		text-align: start;
		border-block-end: 1px solid var(--line);
	}
	thead th {
		/* The column is as wide as its longest word. */
		overflow-wrap: break-word;
		font-size: 0.8125rem;
	}
	.bar {
		display: inline-block;
		width: 60%;
		height: 0.7em;
		border-radius: 0.35em;
	}
	/* The map of the quests has boxes with an edge, and its rule holds for every drawing. */
	.bar rect {
		fill: var(--go);
		stroke: none;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
		padding: 0.6rem 0.9rem;
		border-radius: 0.9rem;
		font-size: 0.875rem;
		background: var(--button);
	}
	li p {
		margin: 0.25rem 0 0;
	}
	li small {
		margin-inline-start: 0.4rem;
	}
</style>
