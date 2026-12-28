<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import type { Claim, Placement } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Labels from './Labels.svelte';

	/** `listed`: in a list, which says once that surfaces were not read. */
	let {
		placement,
		listed = false,
		said = [],
		page
	}: { placement: Claim<Placement[]>; listed?: boolean; said?: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const surfaceOf = (p: Placement) =>
		p.surfaceState === 'disputed' && p.surfaceByTag.length > 0
			? m.disputed(p.surfaceByTag.map((s) => m.surface[s]).join(' / '))
			: p.surface
				? `${m.surface[p.surface]} (${m.surfaceState[p.surfaceState]})`
				: m.surfaceState[p.surfaceState];
	/** How sure the claim is, is about the tags then, so it stands beside them. */
	const read = $derived((placement.value ?? []).filter((p) => p.surfaceState === 'read_in_client'));
</script>

{#each placement.value ?? [] as p, i (i)}
	<div class="line">
		{m.putOn}: <Labels labels={p.tags} {page} />
		{#if listed || read.length > 0}<ClaimState claim={placement} {said} {page} />{/if}
	</div>
	{#if !listed || p.surfaceState !== 'not_read'}<p>{m.surfaceLabel}: {surfaceOf(p)}</p>{/if}
{/each}
{#if (!listed && read.length === 0) || !placement.value?.length}<ClaimState block claim={placement} {said} {page} />{/if}
{#if (placement.value?.length ?? 0) > 1}<p class="note">{m.severalValues}</p>{/if}
{#if !listed && read.length > 0}
	<p class="note">{[m.clientSurface, m.placementOpen(read.some((p) => p.surface === 'ground'), read.some((p) => p.tags.length > 0))].join(m.space)}</p>
{/if}
