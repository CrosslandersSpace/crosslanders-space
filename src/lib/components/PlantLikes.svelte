<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { Tag, Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { searchQuery } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { CategoryChoice } from '../server/read-model/item-page.ts';
	import type { ItemPage } from '../server/read-model/read.ts';
	import Aside from './Aside.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import Pieces from './Pieces.svelte';

	/** Of a plant: how happy it can be, and what it likes, each with a way to all that are so. Of a decoration: the plants that like it. */
	let { item, choices, small, page }: { item: ItemPage; choices: CategoryChoice[]; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m.plants);
	/** Only what can fall ill has a medicine. */
	const fallsIll = $derived((item.needs ?? []).some((n) => n.goal === 'tree_medicine'));
	/** All that are so. A condition of several parts has no such list. */
	const listOf = (tags: Tag[]) => {
		const [only] = tags;
		const key = tags.length === 1 && only!.role !== 'no' && 'label' in only! ? choices.find((c) => 'label' in c.name && c.name.label === only.label)?.key : undefined;
		return key === undefined ? null : `/${page.locale}/${viewById('I01V').path}${searchQuery({ text: '', categories: [key], method: null })}`;
	};
	const sides = $derived([false, true].map((bad) => ({ bad, some: (item.plant?.likes ?? []).filter((l) => (l.disliked ?? false) === bad).map((l) => ({ ...l, href: listOf(l.tags ?? []) })) })).filter((s) => s.some.length > 0));
	const pieces = (targets: Target[]) => targets.map((target) => ({ kind: 'thing' as const, target, quantity: null, preference: null }));
</script>

{#if item.plant}
	<dl class="plant">
		{#if item.plant.highest !== null}
			<div>
				<dt>{m.highest}</dt>
				<dd><b><span class="heart" aria-hidden="true">♥</span> <Digits text={String(item.plant.highest)} {page} /></b>{#if fallsIll}<small>{m.good}</small>{/if}</dd>
			</div>
		{/if}
		{#each sides as { bad, some } (bad)}
			<div>
				<dt>{bad ? m.dislikes : m.likes}</dt>
				<dd class="kinds">
					{#each some as { tags, examples, href }, i (i)}
						<div>
							{#snippet words()}{#each tags ?? [] as tag, t (t)}{t > 0 ? ' + ' : ''}{tag.role === 'all' ? '' : `${page.m.role[tag.role]}: `}<GameText word={page.labelOf(tag)} {page} />{/each}{/snippet}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
							{#if href}<a class="all" {href}>{@render words()}</a>{:else}<span class="all">{@render words()}</span>{/if}
							<Pieces pieces={pieces(examples)} {small} more="#tab-about" {page} />
						</div>
					{/each}
				</dd>
			</div>
		{/each}
	</dl>
	<Aside about={m.likes} words={m.open} />
{:else if item.likedBy}
	<dl class="plant quiet">
		<div>
			<dt>{m.likedBy}</dt>
			<dd><Pieces pieces={pieces(item.likedBy.examples)} {small} more="#tab-about" {page} />{#if item.likedBy.total > item.likedBy.examples.length}<small>{page.m.screen.andOthers}</small>{/if}</dd>
		</div>
	</dl>
{/if}

<style>
	.plant {
		display: grid;
		margin: 0.25rem 0 0.5rem;
	}
	.plant > div {
		display: grid;
		grid-template-columns: fit-content(35%) minmax(0, 1fr);
		align-items: start;
		gap: 0 0.75rem;
	}
	dt {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		/* The column is as wide as its longest word. */
		overflow-wrap: break-word;
		font-weight: 400;
	}
	dd,
	.kinds > div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
		min-height: 2.75rem;
		margin: 0;
	}
	.kinds {
		display: grid;
	}
	.heart {
		color: #b3375a;
	}
	.all {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0 0.7rem;
		border: solid transparent;
		border-width: 0.4rem 0;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button) padding-box;
	}
	a.all:hover {
		background-color: var(--chosen);
	}
	.quiet dt,
	small {
		font-size: 0.8125rem;
		color: var(--quiet);
	}
</style>
