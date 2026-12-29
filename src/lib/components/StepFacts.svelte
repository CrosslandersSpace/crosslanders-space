<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { namedBy, neededFor, peopleOf } from '../path-needs.ts';
	import type { Stop } from '../path-stops.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Portrait } from '../server/editorial/stories.ts';
	import Aim from './Aim.svelte';
	import FeatureName from './FeatureName.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import StepEnds from './StepEnds.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What a step of the path asks for and whom one meets, as pictures. Nothing stands here that is not there. */
	let { stop, small, faces, page }: { stop: Stop & { step: NonNullable<Stop['step']> }; small: Record<string, Picture>; faces: Record<string, Portrait>; page: PageContext } = $props();
	const m = $derived(page.m.firstSteps);
	const step = $derived(stop.step);
	/** A condition that has no name helps nobody. */
	const needs = $derived(neededFor(step).filter((n) => n.target.state === 'resolved' || (n.targetTags ?? []).some((t) => namedBy(page, t) !== null)));
	const people = $derived(peopleOf(step));
	const opens = $derived(
		(step.opens?.value ?? []).filter(({ unlock }) => (unlock.feature ? namedBy(page, unlock.feature.name) !== null : unlock.state === 'resolved'))
	);
	const ends = $derived(step.days.flatMap((d) => d.ends ?? [])[0]);
</script>

<div class="facts">
	{#if people.length > 0}
		<section>
			<h2>{m.people}</h2>
			<ul>
				{#each people as target, i (i)}
					{const face = $derived(target.state === 'resolved' ? faces[target.ref.id] : undefined)}
					<li>{#if face}<img class="face" src={face.path} width={face.width} height={face.height} alt="" />{/if}<span><TargetLink {target} {page} /></span></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if needs.length > 0}
		<section>
			<h2>{m.needs}</h2>
			<ul>
				{#each needs as goal (goal.position)}
					{const picture = $derived(goal.target.state === 'resolved' ? small[goal.target.ref.id] : undefined)}
					<li>{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" />{/if}<span><Aim objective={{ ...goal, things: null, numbers: null }} {page} /></span></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if opens.length > 0}
		<section>
			<h2>{m.opens}{#if step.opens!.state !== 'confirmed_source'}<i>{page.m.talk.maybe}</i>{/if}</h2>
			<ul>{#each opens as { unlock }, i (i)}<li><span>{#if unlock.feature}<FeatureName name={unlock.feature.name} {page} />{:else}<TargetLink target={unlock} {page} />{/if}</span></li>{/each}</ul>
		</section>
	{/if}
</div>
<StatedPeriods periods={step.periods} noted {page} />
{#if step.days.length > 0}<p class="note">{m.waitHere}{#if ends}{page.m.seen.end}{page.m.systems.space}<StepEnds {ends} {page} />{/if}</p>{/if}

<style>
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
	}
	h2 {
		margin: 0 0 0.3rem;
		font-size: 0.95rem;
		color: var(--go);
	}
	i {
		margin-inline-start: 0.5rem;
		padding: 0.05rem 0.6rem;
		border-radius: 1rem;
		font-size: 0.875rem;
		font-style: normal;
		color: var(--ink);
		background: var(--chosen);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2.75rem;
		margin: 0;
		font-weight: 700;
	}
	img {
		width: 3.25rem;
		height: 3.25rem;
		object-fit: contain;
		border-radius: 0.75rem;
		background: var(--button);
	}
	.face {
		object-fit: cover;
		object-position: top;
		border-radius: 50%;
	}
</style>
