<script lang="ts">
	import type { Target, WebCollection } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/**
	 * What a collection of the game is, and the way back to those that it is in. `within`: those that it stands inside
	 * on this page, from the outside. What that shows already is not said again.
	 */
	let { collection, within = [], page }: { collection: WebCollection; within?: WebCollection[]; page: PageContext } = $props();
	const m = $derived(page.m.collection);
	const isAround = (targets: Target[]) =>
		targets.length === 1 && targets.every((t) => t.state === 'resolved' && within.some((c) => c.id === t.ref.id));
	// null: a collection of this kind is in none.
	const above = $derived([
		{ title: m.group, targets: collection.groups },
		{ title: m.category, targets: collection.categories }
	].filter(({ targets }) => targets && !isAround(targets)));
</script>

<!-- What it stands in has said the kind of its contents. -->
{#if within.length === 0}<p>{page.m.questKind}: {m.kind[collection.kind]}</p>{/if}
{#each above as { title, targets } (title)}
	{#if targets}
		<p>
			{title}:
			{#each targets as target, i (i)}{i > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{:else}<span class="unknown">{page.m.gap.unknown}</span>{/each}
		</p>
	{/if}
{/each}
