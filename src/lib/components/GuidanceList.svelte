<script lang="ts">
	import type { GuidanceEntity } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import RecordText from './RecordText.svelte';
	import TargetLink from './TargetLink.svelte';
	import TournamentFacts from './TournamentFacts.svelte';
	import TutorialTexts from './TutorialTexts.svelte';

	/** Records of one type. What holds for all of them is said once, above them. */
	let { records, page }: { records: GuidanceEntity[]; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const type = $derived(records[0]?.type);
	const targetOf = ({ type, id }: GuidanceEntity) => ({ state: 'resolved', ref: { type, id } }) as const;
</script>

{#if type}<p>{m[`${type}s`]}</p>{/if}
{#if type === 'tutorial'}<p class="note">{m.button}</p>{/if}
{#if type === 'landmark'}
	<ul class="links">
		{#each records as record (record.id)}<li><TargetLink target={targetOf(record)} {page} /></li>{/each}
	</ul>
{:else}
	{#each records as record (record.id)}
		<section class="card">
			<h3><TargetLink target={targetOf(record)} {page} /></h3>
			{#if record.type === 'tournament'}
				<TournamentFacts {record} listed {page} />
			{:else if record.type === 'tutorial'}
				<TutorialTexts {record} level={4} {page} />
			{:else if record.type === 'announcement'}
				<RecordText of={record} field="description" named={record.text.value?.description ?? false} {page} />
			{/if}
		</section>
	{/each}
{/if}
