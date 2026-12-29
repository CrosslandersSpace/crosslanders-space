<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import { MAX_NAME } from '../boards/model.ts';
	import type { PageContext } from '../page-context.ts';
	import { BOARDS } from '../waystation/places.ts';
	import BoardModes from './BoardModes.svelte';

	/** The boards of the reader on the page of an item. The script fills it in; the server knows nothing of them. */
	let { id, page }: { id: string; page: PageContext } = $props();
	const t = $derived(page.m.boards);
</script>

<details lang={scriptLang(page.locale)} class="card records" data-boards="panel" data-id={id}>
	<summary>{t.panel.title}<span data-part="summary"></span></summary>
	<p data-when="off">{t.off}</p>
	<ul class="results" data-when="on" data-part="boards" aria-label={t.panel.title} hidden></ul>
	<form class="search" data-when="on" data-part="form" aria-label={t.create} autocomplete="off" hidden>
		<label for="board-name">{t.name}</label>
		<input id="board-name" data-part="name" maxlength={MAX_NAME} />
		<BoardModes part="mode" {page} />
		<button type="submit">{t.panel.create}</button>
	</form>
	<p data-part="status" role="status"></p>
	<p class="note" data-when="on" hidden>{t.where}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
	<p class="links"><a href="/{page.locale}/{BOARDS}">{t.panel.open}</a></p>
</details>
