<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import { once } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ErrandList } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import Aim from './Aim.svelte';
	import GameText from './GameText.svelte';
	import ObjectiveNotes from './ObjectiveNotes.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import ShownIn from './ShownIn.svelte';
	import Things from './Things.svelte';
	import WordText from './WordText.svelte';

	let { lists, page }: { lists: ErrandList[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const objectives = $derived(lists.flatMap((l) => l.errands.flatMap((e) => e.objectives)));
	/** Two with one name are told apart by what there is to do. */
	const names = $derived(lists.flatMap((l) => l.errands.map((e) => page.nameOf(e.ref))));
	const isTwin = (ref: EntityRef) => names.filter((n) => n !== null && n === page.nameOf(ref)).length > 1;
</script>

{#snippet title(ref: EntityRef, word: ReturnType<PageContext['wordOf']>)}
	<h3>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
		<a class="to" href={page.pathOf(ref)} aria-describedby={isTwin(ref) ? `errand-${ref.id}` : undefined}>{#if word}<WordText {word} {page} />{:else}{m.nameless}{/if}</a>{#if word}<ShownIn languages={[word.fallback]} {page} />{/if}
	</h3>
{/snippet}

<Aside words={m.errandNote} />
<ObjectiveNotes {objectives} {page} />
{#each lists as { list, errands }, i (i)}
	<h2><GameText word={page.labelOf(list)} {page} /></h2>
	<div class="cards">
	{#each errands as errand (errand.ref.id)}
		<section class="card">
			{@render title(errand.ref, page.wordOf(errand.ref))}
			<p class="kind"><GameText word={page.kindOf(errand.questKind)} otherwise={m.questKinds[errand.questKind]} {page} /></p>
			<p class="part raw">{m.objectives}</p>
			<ul id="errand-{errand.ref.id}">
				{#each errand.objectives as o (o.position)}
					<li>
						{m.objectiveKind[o.kind]}:
						<Aim objective={o} matches={o.matches?.rows} rest={o.matches && o.matches.total > o.matches.rows.length ? { count: o.matches.total - o.matches.rows.length, href: page.pathOf(errand.ref) } : undefined} {page} />
						<ObjectiveValues objective={o} {page} listed />
					</li>
				{:else}<li class="unknown">{m.noInformation}</li>{/each}
			</ul>
			<p class="part">{m.rewards}</p>
			{#each errand.rewards as slots, j (j)}<Things slots={once(slots)} {page} />{:else}
				<p class="unknown">{m.noInformation}</p>
			{/each}
		</section>
	{/each}
	</div>
{:else}<p class="unknown">{m.noInformation}</p>{/each}

<style>
	.card {
		position: relative;
	}
	/* The whole tile leads to the errand, but for the things in it, which open their own card. */
	.card .to {
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
	}
	.card .to::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	.card.card:hover {
		background: var(--chosen);
	}
	.card .to:focus-visible {
		outline: none;
	}
	.card:has(.to:focus-visible) {
		outline: 3px solid var(--ink);
		outline-offset: 2px;
	}
	.card > :not(h3) :global(:is(a, button, summary)) {
		position: relative;
		z-index: 1;
	}
	.kind {
		font-size: 0.75rem;
		color: var(--quiet);
	}
</style>
