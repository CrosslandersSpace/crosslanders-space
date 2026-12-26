<script lang="ts">
	import type { Claim, Placement } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Labels from './Labels.svelte';

	let { placement, page }: { placement: Claim<Placement[]>; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const surfaceOf = (p: Placement) =>
		p.surfaceState === 'disputed' && p.surfaceByTag.length > 0
			? m.disputed(p.surfaceByTag.map((s) => m.surface[s]).join(' / '))
			: p.surface
				? `${m.surface[p.surface]} (${m.surfaceState[p.surfaceState]})`
				: m.surfaceState[p.surfaceState];
</script>

<ClaimState block claim={placement} {page} />
{#each placement.value ?? [] as p, i (i)}
	<p>{m.putOn}: <Labels labels={p.tags} {page} /></p>
	<p>{m.surfaceLabel}: {surfaceOf(p)}</p>
	{#if placement.value!.length > 1}<p class="note">{m.settings(p.settings)}</p>{/if}
{/each}
