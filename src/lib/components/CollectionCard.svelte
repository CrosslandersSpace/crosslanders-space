<script lang="ts">
	import { collectionAnchor } from '../contracts/links.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import type { ListedCollection } from '../server/read-model/read.ts';
	import Self from './CollectionCard.svelte';
	import CollectionPlace from './CollectionPlace.svelte';
	import GameText from './GameText.svelte';
	import RecordOpen from './RecordOpen.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * A collection of the game with those that stand inside it: the groups folded, and the sets of a group below each other.
	 * `own`: with places for the reader's own records of what it has. `within`: what this stands in, from the outside.
	 */
	let {
		record,
		own = false,
		within = [],
		page
	}: { record: ListedCollection; own?: boolean; within?: ListedCollection[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const top = $derived(within.length === 0);
	const items = $derived(record.items ?? []);
	/** Nothing can be noted here about a member whose name is not for readers. */
	const uncounted = $derived(new Set(items.flatMap((t) => (t.state === 'resolved' && !page.wordOf(t.ref) ? [t.ref.id] : []))).size);
	const marked = $derived(items.some((t) => t.state === 'resolved' && page.wordOf(t.ref)));
	/** In the order of the game, with those that it does not name at the end. */
	const listed = $derived(
		(record.items ?? record.members ?? []).map((target) => ({
			target,
			part: target.state === 'resolved' && target.ref.type === 'collection' ? record.parts.find((p) => p.id === target.ref.id) : undefined
		}))
	);
	const lines = $derived(listed.filter((l) => !l.part).map((l) => l.target));
	const parts = $derived([...new Set([...listed.flatMap((l) => l.part ?? []), ...record.parts])]);
	const kinds = $derived([...new Set(parts.map((p) => m.collection.kind[p.kind]))].join(m.search.between));
	/** Said once for the whole card. */
	const hasRewards = (c: ListedCollection): boolean => (c.rewards !== null && c.grantCondition === 'not_given') || c.parts.some(hasRewards);
</script>

{#snippet content()}
	<CollectionPlace collection={record} {within} {page} />
	{#if top && hasRewards(record)}<p class="unknown">{m.collection.grant}</p>{/if}
	{#if top}<h3>{m.contents}{kinds && ` (${kinds})`}</h3>{:else if kinds}<p>{m.contents}: {kinds}</p>{/if}
	{#if lines.length > 0}
		<ul class="links">
			{#each lines as target, i (i)}
				<li>
					<TargetLink {target} {page} />
					{#if own && target.state === 'resolved' && target.ref.type === 'item' && page.wordOf(target.ref)}<span class="own" data-record="item:{target.ref.id}"></span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if own && items.length > 0}
		<!-- What the reader has of it. The whole is known only if every member is. Those whose name is not shown are left out. -->
		<ul class="note" data-share={items.every((t) => t.state === 'resolved') ? 'whole' : 'part'} data-uncounted={uncounted} hidden></ul>
		{#if marked}<RecordOpen collection={{ ref: record, uncounted }} level={top ? 3 : 4} {page} />{/if}
	{/if}
	{#if record.rewards}
		{#if top}<h3>{m.rewards}</h3>{:else}<p class="part">{m.rewards}</p>{/if}
		<Slots slots={record.rewards.map((r) => ({ kind: 'target', conditional: false, tags: null, ...r }))} {page}>
			{#snippet after(i)}<SeenAnswers facts={seenOf(record, ['reward_quantity'], [i])} {page} />{/snippet}
		</Slots>
	{/if}
	{#each parts as part (part.id)}<Self record={part} {own} within={[...within, record]} {page} />{/each}
{/snippet}

{#if top}
	<h2 id={collectionAnchor(record.id)}><GameText word={page.wordOf(record)} {page} /></h2>
	{@render content()}
{:else if record.kind === 'group'}
	<details open={record.open}>
		<summary id={collectionAnchor(record.id)}><GameText word={page.wordOf(record)} {page} /> ({(record.members ?? record.parts).length})</summary>
		{@render content()}
	</details>
{:else}
	<section>
		<h3 id={collectionAnchor(record.id)}><GameText word={page.wordOf(record)} {page} /></h3>
		{@render content()}
	</section>
{/if}
