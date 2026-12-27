<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import type { RecordAxis } from '../records/model.ts';
	import RecordCategories from './RecordCategories.svelte';
	import RecordRows from './RecordRows.svelte';

	/**
	 * What the reader has noted as no and, in a list of its own, what nothing is noted about. The second is no list of
	 * what is missing: the site does not know that. `collection`: only of the collection that this stands in, with how
	 * many of its members are left out because their name is not for readers. The page has said all about records before.
	 * `level`: of the headings.
	 */
	let { collection = null, level = 3, page }: { collection?: { id: string; uncounted: number } | null; level?: 3 | 4; page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.open);
	const id = $derived(collection ? `open-${collection.id}` : 'open');
	/** A collection has items, and what makes sense for all of them. */
	const axes = $derived<RecordAxis[]>(collection ? ['obtained', 'owned'] : ['obtained', 'owned', 'unlocked', 'learned']);
	const pathOf = (view: 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}/`;
</script>

<details
	class={collection ? undefined : 'card records'}
	data-records={collection ? 'collection' : 'open'}
	data-item={collection ? undefined : pathOf('I02V')}
	data-recipe={collection ? undefined : pathOf('G07')}
	data-uncounted={collection?.uncounted}
	data-when="on"
	hidden
>
	<summary>{t.title}</summary>
	{#if !collection}<p data-part="names" role="status"></p>{/if}
	<div class="search" data-part="choice">
		<label for="{id}-question">{t.question}</label>
		<select id="{id}-question" data-part="question" autocomplete="off">
			{#each axes as axis (axis)}<option value={axis}>{r.axes[axis]}</option>{/each}
		</select>
		{#if !collection}
			<label for="{id}-category">{r.overview.category}</label>
			<select id="{id}-category" data-part="category" autocomplete="off" disabled>
				<option value="">{r.overview.any}</option>
				<RecordCategories {page} />
			</select>
		{/if}
	</div>
	<!-- Without the names there are no lists, so they wait for them. -->
	<div data-part="lists" hidden={!collection}>
		{#if !collection}<p class="note">{t.note}</p>{/if}
		<svelte:element this={`h${level}`} id="{id}-no" data-part="title-no">{t.no('')}</svelte:element>
		<RecordRows part="no" label="{id}-no" {page} />
		<svelte:element this={`h${level}`} id="{id}-none" data-part="title-none">{t.none('')}</svelte:element>
		{#if !collection}<p class="note">{t.noneNote}</p>{/if}
		<RecordRows part="none" label="{id}-none" {page} />
		<ul class="note" data-part="left"></ul>
	</div>
</details>
