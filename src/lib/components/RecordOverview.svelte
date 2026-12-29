<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import { AXES_OF, type RecordAxis, type RecordType } from '../records/model.ts';
	import RecordCategories from './RecordCategories.svelte';
	import RecordRows from './RecordRows.svelte';

	/** Everything the reader has noted, and what share of the game that is. The script fills it in. */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.overview);
	const TYPES = Object.keys(AXES_OF) as RecordType[];
	const AXES: RecordAxis[] = ['obtained', 'owned', 'unlocked', 'learned'];
	const LEADS = ['owned:yes', 'obtained:yes', 'owned:no'] as const;
	const leadWords = (lead: (typeof LEADS)[number]) => (lead === 'owned:no' ? r.no.owned : lead === 'owned:yes' ? r.yes.owned : r.yes.obtained);
	const items = $derived(`/${page.locale}/${viewById('I01V').path}`);
	const pathOf = (view: 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}/`;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the path of a view -->
<section lang={scriptLang(page.locale)} class="records" data-records="overview" data-item={pathOf('I02V')} data-recipe={pathOf('G07')} aria-labelledby="records">
	<h2 class="raw" id="records">{r.own}</h2>
	<p class="wide" data-when="off">{r.off}</p>
	<p class="where note">{r.where}</p>
	<p class="line"><b data-when="on" data-part="kept" hidden></b>
		<!-- The same marks on the pictures of everything. What is chosen is kept for this tab, and never in the address. -->
		{#each LEADS as lead (lead)}<a href={items} data-lead={lead} hidden>{leadWords(lead)} <b></b></a>{/each}
	</p>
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
				<RecordCategories {page} />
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
		<h3 id="own-list">{t.list}</h3>
		<p class="note">{t.listNote}</p>
		<RecordRows part="list" label="own-list" {page} />
		<p data-part="status" role="status"></p>
		<div class="search"><button type="button" data-part="undo" hidden>{r.many.undo}</button></div>
	</details>
</section>

<style>
	.where,
	.line,
	.wide {
		flex-basis: 100%;
		margin: 0;
	}
	/* As high as the links from the start, whatever the script puts beside it. */
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1rem;
		min-height: 2.75rem;
		font-size: 0.875rem;
	}
	.line a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
	/* Where scripts run these words would only come and go. They are there again if the script says why it cannot. */
	@media (scripting: enabled) {
		.wide:not(:global([data-said])) {
			position: absolute;
			clip-path: inset(50%);
		}
	}
</style>
