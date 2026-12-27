<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** Who speaks in the texts of a quest, and nothing about who gives it. */
	let { speakers, page }: { speakers: Target[]; page: PageContext } = $props();
	const m = $derived(page.m.people);
	const known = $derived(speakers.filter((s) => s.state === 'resolved'));
	const unknown = $derived(speakers.length - known.length);
</script>

{#if speakers.length > 0}
	<h2>{m.speakers}</h2>
	<p class="note">{m.speakersNote}</p>
	{#if known.length > 0}
		<ul class="links">
			{#each known as target (target.ref.id)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
	{/if}
	{#if unknown > 0}<p class="unknown">{m.unknownSpeakers(unknown)}</p>{/if}
{/if}
