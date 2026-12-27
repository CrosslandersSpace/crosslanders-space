<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { ItemPage } from '../server/read-model/read.ts';

	/** Ways to the parts of a long page: how to get the item, what it is for, what selling gives, what names it. */
	let { entity, ways, uses, page }: { entity: ItemPage; ways: boolean; uses: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const parts = $derived(
		[
			['part-ways', m.acquisition, ways] as const,
			['part-uses', m.uses, uses] as const,
			['part-sell', m.sell, entity.sell.length > 0] as const,
			['part-named', m.backlinksTitle, entity.backlinks.length > 0 || entity.shops.length > 0] as const
		].filter(([, , there]) => there)
	);
</script>

{#if parts.length > 1}
	<nav aria-label={m.item.parts}>
		<ul>
			{#each parts as [id, title] (id)}<li><a href="#{id}">{title}</a></li>{/each}
		</ul>
	</nav>
{/if}
