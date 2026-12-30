<script lang="ts">
	import { partsOf } from '../collection-parts.ts';
	import { collectionAnchor } from '../contracts/links.ts';
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ListedCollection } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import Self from './CollectionCard.svelte';
	import CollectionPlace from './CollectionPlace.svelte';
	import GameText from './GameText.svelte';
	import Mention from './Mention.svelte';
	import PersonRewards from './PersonRewards.svelte';
	import SeenAnswers from './SeenAnswers.svelte';

	/**
	 * A collection of the game with those that stand inside it: the groups folded, and the sets of a group beside each other,
	 * as pictures with the reader's own marks. `within`: what this stands in, from the outside. `opened`: the group that is open at first.
	 */
	let { record, small, opened = null, within = [], page }: { record: ListedCollection; small: Record<string, Picture>; opened?: string | null; within?: ListedCollection[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const top = $derived(within.length === 0);
	const word = $derived(page.wordOf(record));
	const itemsIn = (c: ListedCollection): Target[] => [...(c.items ?? []), ...c.parts.flatMap(itemsIn)];
	const items = $derived(itemsIn(record));
	/** Nothing can be noted here about a member whose name is not for readers. */
	const uncounted = $derived(new Set(items.flatMap((t) => (t.state === 'resolved' && !page.wordOf(t.ref) ? [t.ref.id] : []))).size);
	const parts = $derived(partsOf(record));
	/** Those that have no card in here. */
	const lines = $derived((record.items ?? record.members ?? []).filter((t) => !(t.state === 'resolved' && t.ref.type === 'collection' && parts.some((p) => p.id === t.ref.id))));
</script>

{#snippet content()}
	<CollectionPlace collection={record} {within} {page} />
	{#if lines.length > 0}
		<ul class="things">
			{#each lines as target, i (i)}
				<li>
					<Mention {target} picture={target.state === 'resolved' ? small[target.ref.id] : undefined} {page} />
					{#if target.state === 'resolved' && target.ref.type === 'item' && page.wordOf(target.ref)}
						<!-- The script makes them work, and says of what they are. -->
						<button class="stamp" type="button" data-stamp data-when="on" data-of="list" hidden aria-pressed="false" aria-label={m.records.yes.obtained}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 18.500 3.500 12.500l2.200-2.200 3.800 3.800 8.800-8.800 2.200 2.200z" /></svg></button>
						<span class="own" data-record="item:{target.ref.id}"></span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if record.rewards}
		{#if record.grantCondition === 'not_given'}<Aside words={m.collection.grant} about={m.rewards} />{/if}
		<div class="rewards">
			<svg viewBox="0 0 24 24" role="img" aria-label={m.rewards}><path d="M3 8h4.300A3 3 0 0 1 12 4.300 3 3 0 0 1 16.700 8H21v5h-1v8H4v-8H3zm7-2.200c-1.300 0-1.300 2.200 0 2.200h1V7c0-.700-.400-1.200-1-1.200zm4 0c-.600 0-1 .500-1 1.200v1h1c1.300 0 1.300-2.200 0-2.200zM6 13v6h5v-6zm7 0v6h5v-6z" /></svg>
			<PersonRewards slots={record.rewards.map((r) => ({ kind: 'target', conditional: false, tags: null, ...r }))} {small} {page} />
		</div>
		{#each record.rewards.keys() as i (i)}<SeenAnswers facts={seenOf(record, ['reward_quantity'], [i])} {page} />{/each}
	{/if}
	{#if parts.length > 0}<div class="parts">{#each parts as part (part.id)}<Self record={part} {small} {opened} within={[...within, record]} {page} />{/each}</div>{/if}
{/snippet}
<!-- What the reader has of it. The whole is known only if every member is. Those whose name is not shown are left out. -->
{#snippet share()}{#if items.length > 0}<span class="share" data-share={items.every((t) => t.state === 'resolved') ? 'whole' : 'part'} data-uncounted={uncounted} hidden></span>{/if}{/snippet}

{#if record.kind === 'group' && !top}
	<details class="group" open={record.id === opened}>
		<summary id={collectionAnchor(record.id)}><GameText {word} {page} /> <small>({(record.members ?? record.parts).length})</small> {@render share()}</summary>
		{@render content()}
	</details>
{:else}
	<section class={['set', { top }]} data-set>
		<div class="head"><svelte:element this={top ? 'h2' : 'h3'} id={collectionAnchor(record.id)}><GameText {word} {page} /></svelte:element>{@render share()}</div>
		{@render content()}
	</section>
{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.75rem;
	}
	h2,
	h3 {
		margin: 0;
		font-size: 1rem;
		line-height: 1.4;
	}
	.top {
		margin-block-start: 1rem;
	}
	.top > .head h2 {
		font-size: 1.125rem;
	}
	.parts {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 21rem), 1fr));
		gap: 0.6rem;
	}
	.set:not(.top) {
		padding: 0.5rem 0.75rem;
		border-radius: 1.2rem;
		background: color-mix(in srgb, var(--button) 45%, var(--paper));
	}
	/* A group has the whole width: its sets stand beside each other. */
	.group {
		grid-column: 1 / -1;
		border-block-start: 1px solid var(--line);
	}
	summary {
		padding-block: 0.65rem;
		font-weight: 700;
	}
	small {
		font-weight: 400;
		color: var(--ink-quiet);
	}
	.things {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.things {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.things > li {
		position: relative;
		display: grid;
		justify-items: center;
		align-content: start;
		margin: 0;
	}
	/* A name and its stamp are one line, and the stamps stand below each other. */
	.things:has(:global(.mention:not(.pictured))) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
	}
	.things > li:has(> :global(.mention:not(.pictured))) {
		grid-template-columns: minmax(0, 1fr) auto;
		justify-items: stretch;
		align-items: center;
	}
	.things :global(.mention:not(.pictured)) {
		padding-inline: 0.35rem;
		font-size: 0.875rem;
		line-height: 1.25;
		overflow-wrap: anywhere;
		hyphens: auto;
		hyphenate-limit-chars: 10 4 3;
		text-wrap: balance;
	}
	.rewards {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.25rem;
	}
	.rewards > svg {
		width: 1.4rem;
		fill: var(--ink-quiet);
	}
	.stamp {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.stamp svg {
		width: 1.6rem;
		height: 1.6rem;
		padding: 0.2rem;
		border: 2px solid var(--control);
		border-radius: 50%;
		fill: none;
	}
	.stamp:hover svg {
		background: var(--chosen);
	}
	.stamp:global([aria-pressed='true']) svg {
		border-color: var(--go);
		fill: var(--on-dark);
		background: var(--go);
	}
	summary .share {
		margin-inline-start: 0.75rem;
		font-weight: 400;
	}
	.share:not([hidden]) {
		display: inline-flex;
		gap: 0.75rem;
	}
	.share > :global(span) {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0;
		font-size: 0.8125rem;
	}
	.share :global(progress) {
		width: 4.5rem;
		height: 0.6rem;
		accent-color: var(--go);
	}
</style>
