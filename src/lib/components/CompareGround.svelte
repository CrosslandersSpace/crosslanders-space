<script lang="ts">
	import type { PageContext } from '../page-context.ts';

	/** How much ground each thing takes, drawn to one scale on the cells of the game. */
	let { things, page }: { things: { name: string; depth: number; width: number }[]; page: PageContext } = $props();
	const m = $derived(page.m.compare);
	const CELL = 12;
	const deep = $derived(Math.max(...things.map((t) => t.depth)));
	const wide = $derived(things.reduce((sum, t) => sum + t.width, 0) + things.length + 1);
	/** Each begins one cell after the one before it, and all stand on the same line in front. */
	const placed = $derived(things.map((t, i) => ({ ...t, x: things.slice(0, i).reduce((sum, b) => sum + b.width, 0) + i + 1, y: deep - t.depth + 1 })));
	const lines = (n: number) => Array.from({ length: Math.floor(n) + 1 }, (_, i) => i);
</script>

<svg class="ground" viewBox="0 0 {wide * CELL} {(deep + 2) * CELL}" width={wide * CELL * 1.5} role="img" aria-label="{m.ground}: {things.map((t) => `${t.name} ${m.size(t.depth, t.width)}`).join(page.m.search.between)}">
	<g class="cells">
		{#each lines(wide) as x (x)}<path d="M{x * CELL} 0V{(deep + 2) * CELL}" />{/each}
		{#each lines(deep + 2) as y (y)}<path d="M0 {y * CELL}H{wide * CELL}" />{/each}
	</g>
	{#each placed as { x, y, width, depth }, i (i)}<rect x={x * CELL} y={y * CELL} width={width * CELL} height={depth * CELL} rx="2" />{/each}
</svg>

<style>
	.ground {
		display: block;
		max-width: 100%;
		max-height: 11rem;
		margin: 0.25rem auto 0;
		border-radius: 0.6rem;
		background: var(--stage);
	}
	path {
		stroke: var(--line);
		stroke-width: 1;
	}
	rect {
		fill: var(--chosen);
		stroke: var(--ink);
		stroke-width: 1.5;
	}
</style>
