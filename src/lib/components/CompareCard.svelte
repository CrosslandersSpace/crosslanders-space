<script lang="ts">
	import { comparedQuery } from '../compare-address.ts';
	import { COMPARED_ROWS, comparedCells, isEmpty, isSame } from '../compare-rows.ts';
	import type { Givers } from '../givers.ts';
	import { itemFacts } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Compared } from '../server/read-model/compared.ts';
	import CompareCell from './CompareCell.svelte';
	import CompareGround from './CompareGround.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import WordText from './WordText.svelte';

	/** Two or three things beside each other, line by line. A line that says the same of all is paler. Nothing here says that one is better. */
	let { things, pictures, small, faces, list, pageFor, page }: {
		things: Compared[];
		pictures: Record<string, Picture>;
		small: Record<string, Picture>;
		faces: Record<string, Picture>;
		/** The address of the list with its conditions. */
		list: string;
		/** Each thing has the texts of its own page. */
		pageFor: (thing: Compared) => PageContext;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const c = $derived(m.compare);
	const shown = $derived(
		things.map((thing) => {
			const own = pageFor(thing);
			const { entity } = thing;
			const word = own.wordOf(entity);
			return { id: entity.id, kind: entity.kind ?? ('other' as const), tile: thing.tile, givers: (thing.givers ?? {}) as Givers, page: own, word, name: word?.text ?? m.unknown, href: own.pathOf({ type: 'item', id: entity.id })!, cells: comparedCells(itemFacts(entity, own), entity.kind, thing.tile, m) };
		})
	);
	/** A line that nothing is known of for any of them is no line. */
	const rows = $derived(COMPARED_ROWS.map((row) => ({ row, cells: shown.map((s) => s.cells[row]) })).filter(({ cells }) => !cells.every(isEmpty)));
	const [path, query = ''] = $derived(list.split('?'));
	const without = (id: string) => path + comparedQuery(query, shown.flatMap((s) => (s.id === id ? [] : [s.id])));
	/** Only if every one of them has one size: a gap would look like a thing without any. */
	const ground = $derived(
		shown.flatMap(({ name, cells: { cells } }) => {
			const sizes = 'pieces' in cells ? cells.pieces.flatMap((p) => (p.kind === 'cells' ? [p] : [])) : [];
			// What hangs on a wall has no depth, and takes no ground.
			return sizes.length === 1 && sizes[0]!.depth > 0 && sizes[0]!.width > 0 ? [{ name, depth: sizes[0]!.depth, width: sizes[0]!.width }] : [];
		})
	);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<table>
	<thead>
		<tr>
			{#each shown as { id, kind, word, name, href, page: own } (id)}
				<th scope="col">
					<a class="thing" {href}>{#if pictures[id]}<img src={pictures[id].path} width={pictures[id].width} height={pictures[id].height} alt="" />{:else}<ItemIcon {kind} />{/if}<span>{#if word}<WordText {word} page={own} />{:else}{m.unknown}{/if}</span></a>
					<a class="out" href={without(id)} data-compare-out={id} aria-label={c.remove(name)} title={c.remove(name)}><span aria-hidden="true">×</span></a>
				</th>
			{/each}
		</tr>
	</thead>
	{#each rows as { row, cells } (row)}
		<tbody class={{ same: isSame(cells) }} data-row={row}>
			<tr><th scope="colgroup" colspan={shown.length}>{c.rows[row]}{#if isSame(cells)}<span class="raw"> ({c.same})</span>{/if}</th></tr>
			<tr>{#each shown as s, i (s.id)}<td><div><CompareCell cell={cells[i]!} tile={s.tile} givers={s.givers} {faces} {small} more={s.href} page={s.page} /></div></td>{/each}</tr>
		</tbody>
	{/each}
</table>
{#if ground.length === shown.length}<CompareGround things={ground} {page} />{/if}

<style>
	table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		text-align: center;
	}
	:is(th, td) {
		padding: 0 0.25rem;
		border: 0;
		vertical-align: top;
		overflow-wrap: anywhere;
	}
	thead th {
		position: relative;
	}
	.thing {
		text-align: center;
		display: grid;
		justify-items: center;
		align-content: start;
		min-height: 2.75rem;
		font-size: 0.875rem;
		line-height: 1.3;
		text-decoration: none;
		color: var(--ink);
	}
	.thing > :is(img, :global(.kind-icon)) {
		width: min(100%, 7rem);
		height: auto;
		aspect-ratio: 1;
		object-fit: contain;
	}
	.out {
		position: absolute;
		inset: 0 0 auto auto;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		text-decoration: none;
		color: var(--ink);
	}
	.out > span {
		display: grid;
		place-items: center;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		font-size: 1.1rem;
		line-height: 1;
		background: var(--button);
	}
	.out:hover > span {
		background: var(--chosen);
	}
	tbody th {
		padding-block: 0.5rem 0;
		border-block-start: 1px solid var(--line);
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--quiet);
	}
	td {
		padding-block-end: 0.4rem;
		font-weight: 700;
	}
	td > div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0 0.4rem;
		min-height: 1.75rem;
		font-size: 0.875rem;
	}
	/* The eye goes to what is different. */
	.same td {
		font-weight: 400;
		color: var(--quiet);
	}
</style>
