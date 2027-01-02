<script lang="ts">
	import { doubtMark } from '../claims.ts';
	import type { ComparedCell } from '../compare-rows.ts';
	import type { ClaimState } from '../contracts/systems.ts';
	import { isEmpty } from '../compare-rows.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Tile } from '../server/read-model/tiles.ts';
	import Pieces from './Pieces.svelte';
	import TileFoot from './TileFoot.svelte';
	import WaySign from './WaySign.svelte';

	/** What one thing has in one line. `more`: its own page, where all of it stands. */
	let { cell, tile, small, more, page }: { cell: ComparedCell; tile: Tile | null; small: Record<string, Picture>; more: string; page: PageContext } = $props();
	const m = $derived(page.m);
</script>

{#snippet doubt(mark: ClaimState | null)}{#if mark && doubtMark(mark, m)}<small>{doubtMark(mark, m)}</small>{/if}{/snippet}

{#if isEmpty(cell)}<span class="nothing"><span aria-hidden="true">–</span><span class="raw">{m.compare.nothing}</span></span>
{:else if 'price' in cell}<TileFoot tile={{ ...tile!, rarity: [] }} {small} all {page} />{#if cell.price?.others}<small>{m.screen.andOthers}</small>{/if}
{:else if 'ways' in cell}
	{#each cell.ways as { key, title, pieces, words, mark } (key)}<span class="way"><WaySign of={key} words={title} />{#if words}<span>{words}</span>{:else}<Pieces {pieces} {small} {more} {page} />{/if}{@render doubt(mark)}</span>{/each}
{:else}{#each cell.pieces as p, i (i)}{#if p.kind === 'cells'}<span class="room">{m.compare.size(p.depth, p.width)} <small>{m.compare.high(p.height)}</small></span>{/if}{/each}<Pieces pieces={cell.pieces.filter((p) => p.kind !== 'cells')} {small} {more} {page} />{@render doubt(cell.mark)}{/if}

<style>
	.way {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0 0.3rem;
		min-width: 0;
	}
	/* The sign of the way says it already, and a column is narrow. */
	.way :global(.giver small) {
		display: none;
	}
	/* Where a column is narrow the height has a line of its own. */
	.room {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 0.3em;
	}
	.room small {
		white-space: nowrap;
	}
	small {
		font-weight: 400;
	}
	.nothing {
		color: var(--quiet);
	}
</style>
