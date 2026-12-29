<script lang="ts">
	import { NEED_GOALS } from '../contracts/item-needs.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import Pieces from './Pieces.svelte';

	/** `own`: what the thing takes, as pictures, and what the game says there with a number. `for`: the things that take it; of many only how many, and where their list is. */
	let { item, side, small, page }: { item: ItemPage; side: 'own' | 'for'; small: Record<string, Picture>; page: PageContext } = $props();
	/** So many can be seen at once. */
	const FEW = 6;
	const m = $derived(page.m);
	const goals = $derived(side === 'for' ? [] : NEED_GOALS.map((goal) => ({ goal, lists: (item.needs ?? []).filter((n) => n.goal === goal) })).filter((g) => g.lists.length > 0));
	const things = $derived(side === 'own' ? [] : item.backlinks.filter((b) => b.kind === 'repair' || b.kind === 'care'));
	const said = $derived(side === 'own' ? (item.said ?? []) : []);
</script>

{#if goals.length + things.length > 0}
	<dl class="needs">
		{#each goals as { goal, lists } (goal)}
			<div>
				<dt>{m.needs.goal[goal]}</dt>
				<dd>
					{#each lists as { slots }, i (i)}
						{#if i > 0}<span class="or">/</span>{/if}
						<Pieces pieces={slots.map((slot) => ({ kind: 'slot', slot }))} {small} more="#tab-about" {page} />
					{/each}
					{#if lists.length > 1}<small>{m.needs.which}</small>{/if}
				</dd>
			</div>
		{/each}
		{#each things as { key, kind, total, rows } (key)}
			<div>
				<dt>{m.needs[kind === 'repair' ? 'repair' : 'care']}</dt>
				<dd>
					{#if total <= FEW}<Pieces pieces={rows.map(({ ref }) => ({ kind: 'thing', target: { state: 'resolved', ref }, quantity: null, preference: null }))} {small} more="#{key}" {page} />
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a part of the same page -->
					{:else}<a href="#{key}"><Digits text={m.needs.things(total)} {page} /></a>{/if}
				</dd>
			</div>
		{/each}
	</dl>
{/if}
{#each said as label, i (i)}<p class="said"><GameText word={page.labelOf(label)} {page} /></p>{/each}

<style>
	.needs {
		display: grid;
		margin: 0.25rem 0 0.5rem;
	}
	.needs > div {
		display: grid;
		grid-template-columns: fit-content(45%) minmax(0, 1fr);
		align-items: start;
		gap: 0 0.75rem;
	}
	dt {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 400;
	}
	dd {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
		min-height: 2.75rem;
		margin: 0;
	}
	dd > a {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	.said {
		margin: 0.25rem 0;
	}
	.or {
		font-weight: 700;
		color: var(--quiet);
	}
</style>
