<script lang="ts">
	import type { Snippet } from 'svelte';
	import { isQuestLink, type Connection, type ConnectionGroup } from '../contracts/quest-relations.ts';
	import { quantityText } from '../display.ts';
	import type { QuestPage, RelationGroup } from '../server/read-model/read.ts';
	import { mapQuery } from '../quest-address.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import NamingRows from './NamingRows.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What a quest is connected with, in words for each direction. */
	let {
		quest,
		heading,
		pages,
		page
	}: {
		quest: QuestPage;
		heading: Snippet<[RelationGroup<string, unknown>, string]>;
		pages: Snippet<[RelationGroup<string, unknown>, string]>;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const { id, connections, onMap, guideSteps, calendarGuidance, speakers } = $derived(quest);
	/** What other quests state about this one. */
	const named = $derived(quest.backlinks.filter((b) => isQuestLink(b.kind)));
	const days = $derived(calendarGuidance?.value ?? []);
	/** What the release does not have as a field. That is no statement about the quest. */
	const missing = $derived(
		[
			[m.questMap.guidance, guideSteps] as const,
			[m.questMap.days, calendarGuidance] as const,
			[m.people.speakers, speakers] as const
		].flatMap(([words, value]) => (value === undefined ? [words] : []))
	);
	const LIMIT = 10;
	/** A guidance is read as a whole. */
	const shownOf = ({ kind, direction, rows }: ConnectionGroup) => (kind === 'guide_step' && direction === 'to' ? rows.length : LIMIT);
	const nameOf = ({ target }: Connection) => (target?.state === 'resolved' ? page.nameOf(target.ref) : null);
	const isTwin = (row: Connection, { rows }: ConnectionGroup) =>
		row.level === null && nameOf(row) !== null && rows.some((o) => nameOf(o) === nameOf(row) && JSON.stringify(o.target) !== JSON.stringify(row.target));
	/** Once is what everybody expects. */
	const isOnce = ({ quantity }: Connection) => quantity === null || (quantity.state === 'given' && quantity.value === 1);
</script>

{#snippet lines(rows: Connection[], group: ConnectionGroup)}
	<ul class="links">
		{#each rows as row, i (i)}
			<li>
				{#if row.target === null}{m.questMap.noQuest}{:else if row.condition === undefined || row.target.state === 'resolved'}<TargetLink target={row.target} {page} />{/if}
				{#if row.condition !== undefined}{m.condition}{/if}
				{#if isTwin(row, group) && row.target?.state === 'resolved'}{m.systems.numberHere(row.target.ref.id)}{/if}
				{#if !isOnce(row) && row.quantity}{quantityText(row.quantity, m)}{/if}
				{#if row.stage !== null}({m.stage} {row.stage + 1}){/if}
				{#if row.level !== null}({m.level} {row.level}){/if}
				<Tags tags={row.condition ?? null} inline {page} />
			</li>
		{/each}
	</ul>
{/snippet}

{#if connections.length > 0 || named.length > 0 || guideSteps || calendarGuidance}
	<h2>{m.questMap.connections}</h2>
	<p class="note">{m.questMap.connectionsNote}</p>
	{#each connections as group (`${group.kind}/${group.direction}`)}
		<h3>{m.questMap.relation[group.kind][group.direction]}</h3>
		{#if group.kind === 'listed_at_level'}<p class="note">{m.questMap.levelNote}</p>{/if}
		{#if group.kind === 'guide_step' && group.direction === 'to'}<p class="note">{m.questMap.guideNote}</p>{/if}
		{@render lines(group.rows.slice(0, shownOf(group)), group)}
		{#if group.rows.length > shownOf(group)}
			<details>
				<summary>{m.more(group.rows.length - shownOf(group))}</summary>
				{@render lines(group.rows.slice(shownOf(group)), group)}
			</details>
		{/if}
	{/each}
	{#if guideSteps}<ClaimState claim={guideSteps} block {page} />{/if}
	{#each named as group (group.key)}
		{@render heading(group, m.backlinks[group.kind])}
		<NamingRows rows={group.rows.map(({ ref }) => ({ ref }))} open={group.paging.page > 1} {page} />
		{@render pages(group, m.backlinks[group.kind])}
	{/each}
	{#if calendarGuidance}
		<h3>{m.questMap.days}</h3>
		<p class="note">{m.questMap.daysNote}</p>
		<ul class="links">
			{#each days as { expression, target, part }, i (i)}
				<li>
					{m.questMap.day[expression]}: {m.questMap.textOf}
					<TargetLink {target} {page} />
					{#if part?.kind === 'objective'}({m.questMap.objective(part.position + 1)}){:else if part?.kind === 'level'}({m.level} {part.position}){/if}
				</li>
			{/each}
		</ul>
		<ClaimState claim={calendarGuidance} block {page} />
	{/if}
	{#if onMap}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of the view -->
		<p class="links"><a href="/{page.locale}/{viewById('G02').path}{mapQuery(id)}">{m.questMap.showOnMap}</a></p>
	{/if}
{/if}
{#if missing.length > 0}<p class="unknown">{m.questMap.notInRelease(missing.join(m.search.between))}</p>{/if}
