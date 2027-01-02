<script lang="ts">
	import { legendOf } from '../claims.ts';
	import { hasGaps, textsShown } from '../gaps.ts';
	import type { GuidanceEntity } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import Legend from './Legend.svelte';
	import RecordText from './RecordText.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TargetLink from './TargetLink.svelte';
	import TournamentFacts from './TournamentFacts.svelte';
	import TutorialTexts from './TutorialTexts.svelte';

	/** Records of one type. What holds for all of them is said once, above them. */
	let { records, current = null, page }: { records: GuidanceEntity[]; /** The one that is open beside the list. */ current?: string | null; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const type = $derived(records[0]?.type);
	const targetOf = ({ type, id }: GuidanceEntity) => ({ state: 'resolved', ref: { type, id } }) as const;
	const tournaments = $derived(records.filter((r) => r.type === 'tournament'));
	const entry = $derived(legendOf(tournaments.map((r) => r.entry)));
	const rewards = $derived(legendOf(tournaments.map((r) => r.rewards)));
	/** Only if it holds for all of them: a text has no room for a mark. */
	const texts = $derived.by(() => {
		const tutorials = records.filter((r) => r.type === 'tutorial');
		const [one, ...others] = legendOf(tutorials.map((r) => r.texts));
		return one && others.length === 0 && tutorials.every((r) => r.texts.state === one.state) ? one : null;
	});
</script>

{#if type}<Aside words={records.some((r) => r.type === 'landmark' && r.found) ? page.m.recorded.landmarks : m[`${type}s`]} />{/if}
{#if type === 'tutorial'}
	<Aside words={m.untitled} />
	<Aside words={m.button} />
	{#if texts}<Legend titles={[m.texts]} claim={texts} {page} />{/if}
{/if}
{#if hasGaps(page, records.flatMap((r) => textsShown(r, true, page)))}<Aside words={page.m.systems.template} />{/if}
{#each entry as claim (claim.state)}<Legend titles={[m.entry]} {claim} {page} />{/each}
{#each rewards as claim (claim.state)}<Legend titles={[m.rewards]} {claim} {page} />{/each}
{#if tournaments.some((r) => r.statedPeriods)}<Aside words={page.m.periods.note} />{/if}
{#if type === 'landmark'}
	<ul class="places" data-tiles>
		{#each records as record (record.id)}<li><TargetLink target={targetOf(record)} current={record.id === current} {page} /></li>{/each}
	</ul>
{:else}
	<div class="cards" data-tiles>
	{#each records as record (record.id)}
		<section class="card">
			<h3><TargetLink target={targetOf(record)} current={record.id === current} {page} /></h3>
			{#if record.type === 'tournament'}
				<StatedPeriods periods={record.statedPeriods} noted {page} />
				<TournamentFacts {record} listed said={[...entry, ...rewards]} {page} />
			{:else if record.type === 'tutorial'}
				<TutorialTexts {record} listed said={texts} {page} />
			{:else if record.type === 'announcement'}
				<RecordText of={record} field="description" named={record.text.value?.description ?? false} {page} />
				{#if record.region === 'not_read' || record.period === 'not_read'}<p class="unknown">{m.numberNotRead}</p>{/if}
			{/if}
		</section>
	{/each}
	</div>
{/if}

<style>
	.places {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	.places li {
		margin: 0;
		border-radius: 0.9rem;
		background: var(--button);
	}
	.places li:hover {
		background: var(--chosen);
	}
	.places li:has(> :global([aria-current])),
	.cards .card:has(> h3 > :global([aria-current])) {
		background: var(--chosen);
	}
	.places :global(a) {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0.3rem 0.8rem;
		font-size: 0.875rem;
		line-height: 1.3;
		text-decoration: none;
		color: var(--ink);
	}
</style>
