<script lang="ts">
	import { viewById, type ViewId } from '../contracts/views.ts';
	import { filterQuery, type Way } from '../filters.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { itemEn } from '../messages-item.ts';

	/** The way from one item to the list of everything that has to do with it like this. The list looks for the name, or for the number of a thing without one. */
	let { entity, way, page }: { entity: EntityRef; way: (Way & keyof typeof itemEn.find) | null; page: PageContext } = $props();
	const LISTS = {
		offer: 'G06',
		cost: 'G06',
		cost_condition: 'G06',
		material: 'G07',
		material_condition: 'G07',
		liked: 'G05',
		disliked: 'G05',
		liked_condition: 'G05',
		disliked_condition: 'G05'
	} as const satisfies Record<keyof typeof itemEn.find, ViewId>;
	const name = $derived(page.nameOf(entity) ?? (page.wordOf(entity) ? entity.id : null));
</script>

{#if way && name && [...name].length <= MAX_TEXT}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
	<p class="links"><a href="/{page.locale}/{viewById(LISTS[way]).path}{filterQuery(null, { text: name, way, marks: [] })}#found">{page.m.item.find[way]}</a></p>
{/if}
