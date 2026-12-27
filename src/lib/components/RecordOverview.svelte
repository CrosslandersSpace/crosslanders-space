<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { CLASSIFICATION_KINDS } from '../contracts/web.ts';
	import { viewById } from '../contracts/views.ts';
	import { AXES_OF, type RecordAxis, type RecordType } from '../records/model.ts';

	/** Everything the reader has noted, and what share of the game that is. The script fills it in. */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.overview);
	const TYPES = Object.keys(AXES_OF) as RecordType[];
	const AXES: RecordAxis[] = ['obtained', 'owned', 'unlocked', 'learned'];
	const pathOf = (view: 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}/`;
</script>

<section class="records" data-records="overview" data-item={pathOf('I02V')} data-recipe={pathOf('G07')} aria-labelledby="records">
	<h2 id="records">{r.own}</h2>
	<p data-when="off">{r.off}</p>
	<p data-when="on" data-part="kept" hidden></p>
	<p class="note">{r.where}</p>
	<p class="links" data-when="on" hidden><a href="#backup">{r.backup.title}</a></p>
	<!-- Closed: opening it asks for the names of everything, whatever is noted. -->
	<details class="card" data-when="on" data-part="all" hidden>
		<summary>{t.title}</summary>
		<p data-part="names" role="status"></p>
		<form class="search" data-part="choice" aria-label={t.filter} autocomplete="off">
			<label for="own-type">{t.type}</label>
			<select id="own-type" data-part="type">
				<option value="">{t.any}</option>
				{#each TYPES as type (type)}<option value={type}>{t.types[type]}</option>{/each}
			</select>
			<label for="own-category">{t.category}</label>
			<select id="own-category" data-part="category" disabled>
				<option value="">{t.any}</option>
				{#each CLASSIFICATION_KINDS as kind (kind)}<optgroup label={page.m.search.kinds[kind]} data-kind={kind} hidden></optgroup>{/each}
			</select>
			<label for="own-state">{t.state}</label>
			<select id="own-state" data-part="state">
				<option value="">{t.any}</option>
				{#each AXES as axis (axis)}
					<optgroup label={r.axes[axis]}>
						<option value="{axis}:yes">{r.yes[axis]}</option>
						<option value="{axis}:no">{r.no[axis]}</option>
						<option value="{axis}:none">{t.stateNone(r.axes[axis])}</option>
					</optgroup>
				{/each}
				<option value="gone">{t.gone}</option>
			</select>
			<label class="choice" for="own-favorite"><input id="own-favorite" type="checkbox" data-part="favorite" />{t.favorites}</label>
		</form>
		<h3>{t.share}</h3>
		<ul data-part="shares"></ul>
		<p class="note">{t.shareNote}</p>
		<h3>{t.list}</h3>
		<p class="note">{t.listNote}</p>
		<p data-part="found" role="status" tabindex="-1"></p>
		<ul class="results" data-part="rows"></ul>
		<div class="search" data-part="pages" hidden>
			<button type="button" data-part="before">{t.before}</button>
			<span data-part="number"></span>
			<button type="button" data-part="next">{t.next}</button>
		</div>
		<p data-part="status" role="status"></p>
		<div class="search"><button type="button" data-part="undo" hidden>{r.many.undo}</button></div>
	</details>
</section>
