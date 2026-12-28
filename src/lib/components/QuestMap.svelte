<script lang="ts">
	import { EDGE_KINDS, type QuestEdge } from '../contracts/quest-relations.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { mapQuery } from '../quest-address.ts';
	import type { QuestMapContent } from '../server/read-model/quest-list.ts';
	import GameText from './GameText.svelte';
	import QuestDrawing from './QuestDrawing.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `here`: the address of the list of the quests. */
	let { content, here, page }: { content: QuestMapContent; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const { group, chosen, only } = $derived(content);
	/** A group is called by the quest with the most connections that has a name. */
	const groups = $derived(
		content.groups.map((quests) => {
			const first = quests.find((q) => page.nameOf(q.ref) !== null) ?? quests[0]!;
			const name = page.nameOf(first.ref);
			return { ref: first.ref, name, others: quests.length - 1, isOpen: quests.some((q) => q.ref.id === chosen?.ref.id) };
		})
	);
	/** Groups with one name are told apart by the number of that quest. */
	const twins = $derived(new Set(groups.filter((g, i) => g.name !== null && groups.some((o, k) => k !== i && o.name === g.name)).map((g) => g.ref.id)));
	const words = $derived(group?.columns.flat().map((q) => page.nameOf(q.ref)) ?? []);
	/** What tells a quest apart when its name does not. */
	const markOf = (ref: EntityRef) => {
		const name = page.nameOf(ref);
		return page.wordOf(ref) === null || (name !== null && words.filter((w) => w === name).length > 1) ? m.systems.numberHere(ref.id) : null;
	};
	const openOf = (id: string) => group?.unnamed.find((u) => u.id === id)?.count ?? 0;
	const gapsOf = (id: string) => group?.gaps.find((g) => g.id === id)?.stages ?? [];
	const quest = (id: string): EntityRef => ({ type: 'quest', id });
	/** Both ends of a line say it, so that each entry can be read alone. */
	const linesOf = (id: string, edges: QuestEdge[]) =>
		EDGE_KINDS.flatMap((kind) =>
			(['to', 'from'] as const).flatMap((direction) => {
				const others = edges.filter((e) => e.kind === kind && e[direction] === id).map((e) => ({ ref: quest(e[direction === 'to' ? 'from' : 'to']), stage: e.stage }));
				return others.length > 0 ? [{ words: m.questMap.relation[kind][direction], others }] : [];
			})
		);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet named(ref: EntityRef)}
	<TargetLink target={{ state: 'resolved', ref }} {page} />
	{markOf(ref) ?? ''}
{/snippet}
{#snippet names(others: { ref: EntityRef; stage?: number | null }[])}
	<ul class="tags">
		{#each others as { ref, stage }, i (i)}
			<li>{@render named(ref)}{stage == null ? '' : ` (${m.stage} ${stage + 1})`}</li>
		{/each}
	</ul>
{/snippet}

<p class="links"><a href={here}>{m.questMap.list}</a></p>
<p>{m.questMap.mapNote} {m.questMap.notDrawn}</p>
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.kinds.length > 1}
	<nav aria-label={m.questMap.only}>
		<ul>
			<li><a href={here + mapQuery(chosen?.ref.id ?? null)} aria-current={only === null ? 'page' : undefined}>{m.questMap.allKinds}</a></li>
			{#each content.kinds as kind (kind)}
				<li>
					<a href={here + mapQuery(chosen?.ref.id ?? null, kind)} aria-current={only === kind ? 'page' : undefined}>{m.questMap.kind[kind]}</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}
{#if groups.length > 0}
	<nav aria-label={m.questMap.groups}>
		<details open={!group}>
			<summary>{m.questMap.groups} ({groups.length})</summary>
			<ul>
				{#each groups as { ref, others, isOpen } (ref.id)}
					<li>
						<a href={here + mapQuery(ref.id, only)} aria-current={isOpen ? 'page' : undefined}
							><span><GameText word={page.wordOf(ref)} otherwise={`${m.gap.no_text} ${m.systems.numberHere(ref.id)}`} {page} /> {twins.has(ref.id) ? `${m.systems.numberHere(ref.id)} ` : ''}{m.questMap.andOthers(others)}</span></a
						>
					</li>
				{/each}
			</ul>
		</details>
	</nav>
{:else}
	<p>{m.questMap.noGroups}</p>
{/if}

{#if chosen && !group}
	<h2><TargetLink target={{ state: 'resolved', ref: chosen.ref }} {page} /></h2>
	<p>{only ? m.questMap.aloneInKind : m.questMap.alone}</p>
{:else if group}
	<h2>{m.questMap.drawing}</h2>
	<p class="note">{m.questMap.columnNote} {m.questMap.drawingNote}</p>
	<p class="links"><a href="#map-list">{m.questMap.toList}</a></p>
	<QuestDrawing {group} chosen={chosen?.ref.id ?? null} {markOf} {page} />

	<h2 id="map-list">{m.questMap.asList}</h2>
	{#each group.circles as circle, i (i)}
		<p>{m.questMap.circle}</p>
		{@render names(circle)}
	{/each}
	{#each group.columns as column, i (i)}
		<h3>{m.questMap.column(i + 1)}</h3>
		<ul class="results">
			{#each column as { ref } (ref.id)}
				<li>
					{@render named(ref)}
					{#if ref.id === chosen?.ref.id}<strong>({m.questMap.chosen})</strong>{/if}
					{#each linesOf(ref.id, group.edges) as line (line.words)}
						<p class="part">{line.words}</p>
						{@render names(line.others)}
					{/each}
					{#if gapsOf(ref.id).length > 0}
						<p>{m.questMap.stagesWithoutQuest(gapsOf(ref.id).map((s) => String(s + 1)).join(m.search.between))}</p>
					{/if}
					{#if openOf(ref.id) > 0}<p class="unknown">{m.questMap.moreOnPage(openOf(ref.id))}</p>{/if}
				</li>
			{/each}
		</ul>
	{/each}
{/if}
