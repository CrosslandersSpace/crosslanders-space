<script lang="ts">
	import type { WebCollection } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** What a collection of the game is, and the way back to those that it is in. */
	let { collection, page }: { collection: WebCollection; page: PageContext } = $props();
	const m = $derived(page.m.collection);
	// null: a collection of this kind is in none.
	const above = $derived([
		{ title: m.group, targets: collection.groups },
		{ title: m.category, targets: collection.categories }
	]);
</script>

<p>{page.m.questKind}: {m.kind[collection.kind]}</p>
{#each above as { title, targets } (title)}
	{#if targets}
		<p>
			{title}:
			{#each targets as target, i (i)}{i > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{:else}<span class="unknown">{page.m.gap.unknown}</span>{/each}
		</p>
	{/if}
{/each}
