<script lang="ts">
	import type { Speaker } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import Labels from './Labels.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Who speaks in the texts of a quest, and nothing about who gives it. */
	let { speakers, page }: { speakers: Speaker[]; page: PageContext } = $props();
	const m = $derived(page.m.people);
	/** With a link, or at least with what the text calls it. */
	const known = $derived(speakers.filter((s) => s.state === 'resolved' || s.words));
	const unknown = $derived(speakers.length - known.length);
</script>

{#if speakers.length > 0}
	<h2>{m.speakers}</h2>
	<p class="note">{m.speakersNote}</p>
	{#if known.length > 0}
		<ul class="links">
			{#each known as speaker, i (i)}
				<li>
					{#if speaker.state === 'resolved'}<TargetLink target={speaker} {page} />{:else}<span class="unknown">{page.m.details.speakerUnknown}</span>{/if}
					{#if speaker.words}({page.m.details.calledInText}: <Labels labels={speaker.words} {page} />){/if}
				</li>
			{/each}
		</ul>
		{#if known.some((s) => s.words)}<p class="note">{page.m.details.calledNote}</p>{/if}
	{/if}
	{#if unknown > 0}<p class="unknown">{m.unknownSpeakers(unknown)}</p>{/if}
{/if}
