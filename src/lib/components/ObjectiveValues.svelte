<script lang="ts">
	import { namedLines, nothingProven, numberText, objectiveLines, type ObjectiveLine } from '../display.ts';
	import type { Objective, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What the objective says beyond its target. Nothing is shown for an export without these fields. `listed`: in a list, where a part is no heading. */
	let {
		objective,
		page,
		listed = false
	}: { objective: Pick<Objective, 'kind' | 'things' | 'numbers' | 'named'> & Partial<Pick<Objective, 'target' | 'quantity' | 'required'>>; page: PageContext; listed?: boolean } = $props();
	const m = $derived(page.m);
	/** What the line is about, and how its things combine. */
	const nameOf = (line: ObjectiveLine) => {
		const slot = m.valueSlot[line.slot];
		if ('number' in line || line.relation === 'is') return slot;
		return `${slot} (${line.relation === 'one_of' ? m.oneOf : m.role[line.relation]})`;
	};
	/** Left out where the game files state the same number beside the target. */
	const required = $derived(
		objective.required && !(objective.quantity?.state === 'given' && objective.quantity.value === objective.required.value) ? objective.required : null
	);
	/** Nobody can use a line that only says that something is not known. */
	const isKnown = (target: Target) => target.state === 'resolved' || target.state === 'not_shown';
	const says = (line: ObjectiveLine) => 'number' in line || line.things.some((t) => t.slot !== 'object');
	const named = $derived(namedLines(objective).filter(({ items }) => items.some((i) => isKnown(i.target))));
	/** That the files state no number for a thing is said behind the number that the client takes. */
	const all = $derived(
		objectiveLines(
			required?.basis === 'client' && (objective.numbers ?? []).every((n) => n.slot !== 'quantity' || n.quantity.state !== 'given')
				? { ...objective, numbers: (objective.numbers ?? []).filter((n) => n.slot !== 'quantity') }
				: objective
		)
	);
	const groups = $derived(all.map((g) => ({ ...g, lines: g.lines.filter(says) })).filter((g) => g.lines.length > 0));
</script>

{#each groups as { subject, lines } (subject)}
	<!-- A single subject needs no number. -->
	{#if subject !== null && all.length > 1}
		{#if listed}<p class="part">{m.photoSubject(subject + 1)}</p>{:else}<h4>{m.photoSubject(subject + 1)}</h4>{/if}
	{/if}
	{#each lines as line, i (i)}
		<p>
			{nameOf(line)}:
			{#if 'number' in line}
				<Digits text={numberText(line.number, m)} {page} />
			{:else}
				{#each line.things as thing, k (k)}
					{k > 0 ? ' / ' : ''}{#if 'label' in thing}<GameText word={page.labelOf(thing.label)} {page} />{:else if thing.slot === 'object'}<span class="unknown">{m.gap.unknown}</span>{:else}<TargetLink
							target={thing.target}
							{page}
						/>{/if}
				{/each}
			{/if}
		</p>
	{/each}
{/each}
{#each named as { as, items } (as)}
	<p>
		{m.namedAs[as]}:
		{#each items as { target, listed: byTags }, i (i)}
			{i > 0 ? ' / ' : ''}{#if isKnown(target)}<TargetLink {target} {page} />{:else}<span class="unknown">{m.gap.unknown}</span>{/if}
			{#if byTags}({m.meetsCondition}){/if}
		{/each}
	</p>
{/each}
{#if required}<p>{m.countsTo(required.value, required.basis === 'files')}</p>{/if}
<!-- How far these conditions go, and what this mark means, is said once above all objectives. -->
{#if nothingProven(objective)}<span class="unknown">({m.objectiveNothingMark})</span>{/if}
