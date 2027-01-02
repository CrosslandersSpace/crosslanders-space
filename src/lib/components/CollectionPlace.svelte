<script lang="ts">
	import type { Target, WebCollection } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * The way to the collections that this one is in. `within`: those that it stands inside on this page, from the outside.
	 * What that shows already is not said again, and what is not known stands at the end of the page.
	 */
	let { collection, within = [], page }: { collection: WebCollection; within?: WebCollection[]; page: PageContext } = $props();
	const m = $derived(page.m.collection);
	const isAround = (targets: Target[]) =>
		targets.length === 1 && targets.every((t) => t.state === 'resolved' && within.some((c) => c.id === t.ref.id));
	// null: a collection of this kind is in none.
	const above = $derived([
		{ title: m.group, targets: collection.groups },
		{ title: m.category, targets: collection.categories }
	].flatMap(({ title, targets }) => (targets && !isAround(targets) ? [{ title, targets }] : [])));
	const name = $derived(page.spokenOf(collection) ?? page.m.unknown);
</script>

{#each above as { title, targets } (title)}
	{#if targets.length === 0}<Aside words="{title}: {page.m.gap.unknown}" about={name} />
	{:else}<p>{title}: {#each targets as target, i (i)}{i > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}</p>{/if}
{/each}
