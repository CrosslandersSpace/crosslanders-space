<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { RecordAxis } from '../records/model.ts';
	import RecordCategories from './RecordCategories.svelte';
	import RecordRows from './RecordRows.svelte';

	/**
	 * What `RecordOpen.svelte` has in it. `id`: the beginning of its IDs. `level`: of the headings. `collection`: of one
	 * collection of the game. That has items, and the questions that make sense for all of them.
	 */
	let { id, level, collection = false, page }: { id: string; level: 3 | 4; collection?: boolean; page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.open);
	const axes = $derived<RecordAxis[]>(collection ? ['obtained', 'owned'] : ['obtained', 'owned', 'unlocked', 'learned']);
</script>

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
