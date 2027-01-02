<script lang="ts">
	import type { EntityRef, Objective } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import { aimInHint, type HintPart } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import ShownIn from './ShownIn.svelte';

	let {
		quest,
		objective,
		page
	}: {
		quest: EntityRef;
		objective: Pick<Objective, 'position' | 'hintArgs' | 'target' | 'targetTags' | 'quantity' | 'required'>;
		page: PageContext;
	} = $props();
	const hint = $derived(page.hintOf(quest, objective));
	/** Then the page has no line of its own for the target. */
	const aim = $derived(aimInHint(hint, objective));
	const aimPath = $derived(aim && 'ref' in aim && aim.ref ? page.pathOf(aim.ref) : null);
	/** What stands in a gap and is not simply the target that the objective names itself. */
	const guessed = (part: HintPart) => 'text' in part && part.inferred && !(part === aim && aimPath);
	const inferred = $derived(hint?.parts.some(guessed));
	/** To complete a quest once needs no number. */
	const once = $derived(aim !== null && 'ref' in aim && aim.ref?.type === 'quest' && objective.quantity.state === 'given' && objective.quantity.value === 1);
</script>

<!-- The parts stay on one line: a space between them would change the text. Each has its own language. -->
{#if hint}
	<p class="hint">
		<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
		{#each hint.parts as part, i (i)}{#if !('text' in part)}<span class="unknown"
					>[{page.m.gap[part.gap]}]</span
				>{:else}<span class={{ inferred: guessed(part) }} lang={part.fallback ?? page.locale}>{#if part === aim && aimPath}<a href={aimPath}>{part.text}</a>{:else}{part.text}{/if}</span
				>{/if}{/each}
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
		<ShownIn languages={hint.parts.map((p) => ('text' in p ? p.fallback : null))} {page} />
		{#if aim && !once && (!objective.required || objective.quantity.state === 'given')}{quantityText(objective.quantity, page.m)}{/if}
		<!-- In words, not only by the underline, so that everyone gets it. ObjectiveNotes explains them. -->
		{#if inferred}<span class="unknown">({page.m.inferredMark})</span>{/if}
		{#if !hint.complete}<span class="unknown">({page.m.incompleteMark})</span>{/if}
	</p>
{:else}
	<p class="unknown">{page.m.unknown}</p>
{/if}
