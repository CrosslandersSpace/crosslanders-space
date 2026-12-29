<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import type { RecordAxis } from '../records/model.ts';
	import RecordCategories from './RecordCategories.svelte';
	import RecordRows from './RecordRows.svelte';

	/**
	 * What the reader has noted as no and, in a list of its own, what nothing is noted about. The second is no list of
	 * what is missing: the site does not know that. Of one set of the game the marks on its pictures say the same.
	 */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.open);
	const AXES: RecordAxis[] = ['obtained', 'owned', 'unlocked', 'learned'];
	const pathOf = (view: 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}/`;
</script>

<details lang={scriptLang(page.locale)} class="card records" data-records="open" data-item={pathOf('I02V')} data-recipe={pathOf('G07')} data-when="on" hidden>
	<summary>{t.title}</summary>
	<p data-part="names" role="status"></p>
	<div class="search" data-part="choice">
		<label for="open-question">{t.question}</label>
		<select id="open-question" data-part="question" autocomplete="off">
			{#each AXES as axis (axis)}<option value={axis}>{r.axes[axis]}</option>{/each}
		</select>
		<label for="open-category">{r.overview.category}</label>
		<select id="open-category" data-part="category" autocomplete="off" disabled>
			<option value="">{r.overview.any}</option>
			<RecordCategories {page} />
		</select>
	</div>
	<!-- Without the names there are no lists, so they wait for them. -->
	<div data-part="lists" hidden>
		<p class="note">{t.note}</p>
		<h3 id="open-no" data-part="title-no">{t.no('')}</h3>
		<RecordRows part="no" label="open-no" {page} />
		<h3 id="open-none" data-part="title-none">{t.none('')}</h3>
		<p class="note">{t.noneNote}</p>
		<RecordRows part="none" label="open-none" {page} />
		<ul class="note" data-part="left"></ul>
	</div>
</details>
