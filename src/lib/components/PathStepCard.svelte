<script lang="ts">
	import type { Hint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { namedBy, neededFor, peopleOf } from '../path-needs.ts';
	import type { GuideLine, PathStep } from '../server/editorial/first-steps.ts';
	import Aim from './Aim.svelte';
	import ArticleBlock from './ArticleBlock.svelte';
	import FeatureName from './FeatureName.svelte';
	import HintText from './HintText.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import StepEnds from './StepEnds.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** One quest of the path: closed it says what and where, open all that is needed for it. `number` null: it is not on the path. */
	let {
		step,
		line = null,
		number = null,
		together = false,
		open = false,
		here,
		page
	}: { step: PathStep; line?: GuideLine | null; number?: number | null; together?: boolean; open?: boolean; here: string; page: PageContext } = $props();
	const m = $derived(page.m.firstSteps);
	const word = $derived(page.wordOf(step.ref));
	const questPath = $derived(page.pathOf(step.ref));
	const description = $derived.by((): Hint | null => {
		const text = page.textOf(step.ref, 'description');
		return text ? { complete: true, parts: [{ text: text.text, fallback: text.fallback, inferred: false }] } : page.templateOf(step.ref, 'description');
	});
	const short = $derived((line && page.hintOf(line.quest, line.goal)) ?? description);
	/** A condition that has no name helps nobody. The words of the game below still say what to do. */
	const needs = $derived(neededFor(step).filter((n) => n.target.state === 'resolved' || (n.targetTags ?? []).some((t) => namedBy(page, t) !== null)));
	const people = $derived(peopleOf(step));
	const wordsOf = (hint: Hint | null) => JSON.stringify(hint?.parts);
	/** The game repeats a line where only the mark on its map moves on. */
	const todo = $derived(
		step.goals
			.map((goal) => ({ goal, hint: page.hintOf(step.ref, goal) }))
			.filter(({ hint }, i, all) => hint !== null && (i === 0 || wordsOf(hint) !== wordsOf(all[i - 1]!.hint)))
	);
	const waitsAt = (position: number) => step.days.find((d) => d.part?.kind === 'objective' && d.part.position === position);
	/** What has no name says nothing here. The page of the quest has it. */
	const opens = $derived(
		(step.opens?.value ?? []).filter(({ unlock }) => (unlock.feature ? namedBy(page, unlock.feature.name) !== null : unlock.state === 'resolved'))
	);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<details {open}>
	<summary>
		{#if number !== null}{number}.{/if}
		<strong>{#if word}<WordText {word} {page} />{:else}{page.m.unknown}{/if}</strong>
		{#if short}<br />{#each short.parts as part, i (i)}{#if 'text' in part}<span lang={part.fallback ?? page.locale}>{part.text}</span>{:else}[{page.m.gap[part.gap]}]{/if}{/each}{/if}
	</summary>
	{#if together}<p class="note">{m.together}</p>{/if}
	{#each step.told as { lang, blocks }, i (i)}{#each blocks as block (block.id)}<ArticleBlock {block} {lang} {page} />{/each}{/each}
	<StatedPeriods periods={step.periods} {page} />
	{#if needs.length > 0}
		<p class="part">{m.needs}</p>
		<ul>{#each needs as goal (goal.position)}<li><Aim objective={{ ...goal, things: null, numbers: null }} {page} /></li>{/each}</ul>
	{/if}
	{#if people.length > 0}
		<p><strong>{m.people}:</strong> {#each people as target, i (i)}{#if i > 0}{page.m.search.between}{/if}<TargetLink {target} {page} />{/each}</p>
	{/if}
	{#if todo.length > 0}
		<p class="part">{m.todo}</p>
		<ol>
			{#each todo as { goal } (goal.position)}
				<li><HintText quest={step.ref} objective={goal} {page} />{#each [waitsAt(goal.position)].filter((d) => !!d) as { ends }, i (i)}<p class="note">{m.waitHere}{#if ends}{page.m.seen.end}{page.m.systems.space}<StepEnds {ends} {page} />{/if}</p>{/each}</li>
			{/each}
		</ol>
	{/if}
	{#if opens.length > 0}
		<p class="part">{m.opens}{#if step.opens!.state !== 'confirmed_source'}{` (${page.m.systems.mark[step.opens!.state]})`}{/if}</p>
		<ul>
			{#each opens as { unlock }, i (i)}<li>{#if unlock.feature}<FeatureName name={unlock.feature.name} {page} />{:else}<TargetLink target={unlock} {page} />{/if}</li>{/each}
		</ul>
	{/if}
	{#if number !== null}<p><a class="onward" href="{here}?after={step.ref.id}#next">{m.finished}</a></p>{/if}
	<ul class="links">
		{#if questPath}<li><a href={questPath}>{m.quest}</a></li>{/if}
		{#each step.told as { place } (place)}<li><a href="{here}?place={place}">{m.article(page.m.articles.places[place])}</a></li>{/each}
	</ul>
</details>

<style>
	.onward {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0.25rem 1.25rem;
		border: 1px solid var(--control);
		border-radius: 1.6rem;
		background: var(--button);
		font-weight: 700;
		text-decoration: none;
	}
</style>
