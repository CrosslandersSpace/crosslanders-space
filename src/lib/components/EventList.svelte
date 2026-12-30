<script lang="ts">
	import type { WebAnnouncement } from '../contracts/guidance.ts';
	import { ACTIVITY_PARTS } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Events that texts of the game describe. Each leads to the page of its text. */
	let { events, page }: { events: WebAnnouncement[]; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	const isTwin = (ref: WebAnnouncement) => events.filter((r) => page.nameOf(r) === page.nameOf(ref)).length > 1;
	const partsOf = ({ activity }: WebAnnouncement) => ACTIVITY_PARTS.filter((part) => activity?.[part]?.value).map((part) => page.m.recorded.activityPart[part]);
	const rows = $derived(events.map((record) => ({ record, twin: isTwin(record), parts: partsOf(record) })));
</script>

<Aside words={m.events} />
<ul class="links">
	{#each rows as { record, twin, parts } (record.id)}
		<li>
			<TargetLink target={{ state: 'resolved', ref: { type: record.type, id: record.id } }} {page} />{#if twin}{` ${page.m.systems.numberHere(record.id)}`}{/if}
			{#if parts.length > 0}<span class="note">{m.says}: {parts.join(page.m.search.between)}</span>{/if}
			<!-- The text says nothing about these: their name does. -->
			{#if record.scenario?.value}<span class="note">{m.scenario} ({page.m.systems.mark[record.scenario.state]})</span>{/if}
		</li>
	{/each}
</ul>
