<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import type { PageContext } from '../page-context.ts';

	/** A file of everything the reader has noted, or of all boards, and the way back from it. Without the script it is not there. */
	let { boards = false, page }: { boards?: boolean; page: PageContext } = $props();
	const t = $derived((boards ? page.m.boards : page.m.records).backup);
</script>

{#snippet content()}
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
{/snippet}

{#if boards}
	<section lang={scriptLang(page.locale)} class="records" data-boards="backup" aria-labelledby="backup" data-when="on" hidden>
		<h2 id="backup">{t.title}</h2>
		{@render content()}
	</section>
{:else}
	<details lang={scriptLang(page.locale)} class="card records" data-records="backup" data-when="on" hidden>
		<summary id="backup">{t.title}</summary>
		{@render content()}
	</details>
{/if}
