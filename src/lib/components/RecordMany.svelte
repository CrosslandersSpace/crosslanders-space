<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import RecordScript from './RecordScript.svelte';

	/** The same note for many items of a list. The script puts a box beside each of them while this is open. */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	/** Those that make sense for every item. */
	const AXES = ['obtained', 'owned'] as const;
</script>

<RecordScript />
<details class="card records" data-records="list">
	<summary>{r.many.title}</summary>
	<p data-when="off">{r.off}</p>
	<form class="search" data-when="on" data-part="form" aria-label={r.many.form} autocomplete="off" hidden>
		<button type="button" data-part="all">{r.many.all}</button>
		<button type="button" data-part="none">{r.many.none}</button>
		<p data-part="count"></p>
		<label for="record-what">{r.many.what}</label>
		<select id="record-what" data-part="what">
			<option value="">{r.many.choose}</option>
			{#each AXES as axis (axis)}
				<optgroup label={r.axes[axis]}>
					<option value="{axis}:yes">{r.yes[axis]}</option>
					<option value="{axis}:no">{r.no[axis]}</option>
					<option value="{axis}:none">{r.many.forget(r.axes[axis])}</option>
				</optgroup>
			{/each}
			<optgroup label={r.favorite}>
				<option value="favorite:yes">{r.yes.favorite}</option>
				<option value="favorite:none">{r.no.favorite}</option>
			</optgroup>
		</select>
		<button type="submit">{r.many.apply}</button>
		<button type="button" data-part="undo" hidden>{r.many.undo}</button>
	</form>
	<p data-part="status" role="status"></p>
	<p class="note" data-when="on" hidden>{r.where}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
	<p class="links" data-when="on" hidden><a href="/{page.locale}/{viewById('I03V').path}#records">{r.toBackup}</a></p>
</details>
