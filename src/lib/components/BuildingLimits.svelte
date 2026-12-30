<script lang="ts">
	import type { BuildingLimits } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';

	/** How many things there can be in a home or a waystation: a line for each kind, and what each level adds folded. */
	let { claim, page }: { claim: BuildingLimits; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	type Limit = NonNullable<BuildingLimits['value']>['limits'][number];
	/** The game has a word for some kinds. Of the others it says only that there are too many: `quoted`. null: no kind of its own, but all the rest. */
	const nameOf = ({ tags, full }: Limit) => {
		const own = (tags ?? []).filter((t) => t.role !== 'no');
		const named = own.map(page.labelOf).find((w) => 'text' in w && !w.nameless);
		return named ? { word: named, quoted: false } : own.length > 0 ? { word: page.labelOf(full), quoted: true } : null;
	};
	const numberAt = ({ levels }: Limit, level: number) => levels.findLast((l) => l.from <= level)?.number ?? null;
	const limits = $derived((claim.value?.limits ?? []).toSorted((a, b) => Number(nameOf(a) === null) - Number(nameOf(b) === null)));
	const growing = $derived(limits.filter((l) => l.levels.length > 1));
	const steps = $derived([...new Set(growing.flatMap((l) => l.levels.map((s) => s.from)))].sort((a, b) => a - b));
</script>

{#snippet kind(name: ReturnType<typeof nameOf>)}
	{#if !name}{m.limitOthers}{:else if name.quoted}<q><GameText word={name.word} {page} /></q>{:else}<GameText word={name.word} {page} />{/if}
{/snippet}

{#if claim.value}
	<h3>{m.limits[claim.value.area]}</h3>
	<dl class="limits">
		{#each limits as limit, i (i)}
			<div>
				<dt>{@render kind(nameOf(limit))}</dt>
				<dd><Digits text={limit.levels.length > 1 ? m.limitSpan(limit.levels[0]!.number, limit.levels.at(-1)!.number) : String(limit.levels[0]!.number)} {page} /></dd>
			</div>
		{/each}
	</dl>
	{#if growing.length > 0}
		<details>
			<summary>{m.limitLevels}</summary>
			<table>
				<thead><tr><th scope="col">{m.limitLevel}</th>{#each growing as limit, i (i)}<th scope="col">{@render kind(nameOf(limit))}</th>{/each}</tr></thead>
				<tbody>
					{#each steps as level (level)}
						<tr><th scope="row">{level}</th>{#each growing as limit, i (i)}<td><Digits text={String(numberAt(limit, level) ?? '–')} {page} /></td>{/each}</tr>
					{/each}
				</tbody>
			</table>
		</details>
	{/if}
	<Aside words={m.limitsNote} />
{/if}
<ClaimState block {claim} {page} />

<style>
	.limits {
		display: grid;
		gap: 0.35rem;
		max-width: 30rem;
		margin: 0.5rem 0;
	}
	.limits div {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
	dt {
		flex: 1 1 8rem;
	}
	dd {
		/* It never breaks: without room beside the name it stands below. */
		white-space: nowrap;
		margin: 0;
		font-size: 1.15rem;
		font-weight: 700;
	}
	th,
	td {
		padding: 0.2rem 0.6rem;
		text-align: end;
	}
</style>
