<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import RecordScript from './RecordScript.svelte';

	/** Everything the reader has noted: how much it is, a file of it, and the way back from the file. */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.backup);
</script>

<RecordScript />
<section class="records" data-records="backup" data-names="/{page.locale}/names" aria-labelledby="records">
	<h2 id="records">{r.own}</h2>
	<p data-when="off">{r.off}</p>
	<p data-when="on" data-part="kept" hidden></p>
	<p class="note">{r.where}</p>
	<div data-when="on" hidden>
		<h3>{t.title}</h3>
		<p class="note">{t.note}</p>
		<div class="search"><button type="button" data-part="save">{t.save}</button></div>
		<p data-part="saved" role="status"></p>
		<h3>{t.restore}</h3>
		<div class="search">
			<label for="record-file">{t.file}</label>
			<input id="record-file" type="file" accept=".json,application/json" data-part="file" />
		</div>
		<form data-part="preview" aria-labelledby="record-preview" autocomplete="off" hidden>
			<h4 id="record-preview" tabindex="-1" data-part="title">{t.preview}</h4>
			<ul data-part="facts"></ul>
			<div data-part="conflicts"></div>
			<div class="search">
				<button type="submit" data-part="apply">{t.apply}</button>
				<button type="button" data-part="cancel">{t.cancel}</button>
			</div>
		</form>
		<p data-part="status" role="status"></p>
	</div>
</section>
