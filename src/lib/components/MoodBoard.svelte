<script lang="ts">
	import { MAX_NAME, MAX_NOTE } from '../boards/model.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import BoardModes from './BoardModes.svelte';
	import RecordCategories from './RecordCategories.svelte';
	import RecordRows from './RecordRows.svelte';

	/** The boards of the reader, one of them open. The script fills it in; the server knows nothing of them. */
	let { page }: { page: PageContext } = $props();
	const t = $derived(page.m.boards);
	const pathOf = (view: 'I01V' | 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}`;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the paths of views -->
<p>{t.intro}</p>
<section class="records" data-boards="studio" data-item="{pathOf('I02V')}/" data-recipe="{pathOf('G07')}/" data-ways={JSON.stringify(page.m.method)} aria-labelledby="boards">
	<h2 id="boards">{t.title}</h2>
	<p data-when="off">{t.off}</p>
	<p data-when="on" data-part="kept" hidden></p>
	<p class="note">{t.where}</p>
	<p class="links"><a href={pathOf('I01V')}>{t.toSearch}</a></p>
	<div data-when="on" hidden>
		<details class="card" data-part="new">
			<summary>{t.create}</summary>
			<form class="search" data-part="create" aria-label={t.create} autocomplete="off">
				<label for="board-create-name">{t.name}</label>
				<input id="board-create-name" data-part="create-name" maxlength={MAX_NAME} />
				<BoardModes part="create-mode" {page} />
				<p class="note">{t.modeNote}</p>
				<button type="submit">{t.make}</button>
				<p data-part="create-status" role="status"></p>
			</form>
		</details>
		<div class="search" data-part="chooser" hidden>
			<label for="board-open">{t.choose}</label>
			<select id="board-open" data-part="board"></select>
		</div>
		<p data-part="names" role="status"></p>
		<!-- What a step did is said here, also when it deleted the board. -->
		<p data-part="status" role="status"></p>
		<div class="search"><button type="button" data-part="undo" hidden>{t.undo}</button></div>
		<div data-part="open" hidden>
			<h2 data-part="title" tabindex="-1">{t.choose}</h2>
			<p class="template" data-part="board-note"></p>
			<ul data-part="facts"></ul>
			<p class="note">{t.pictureNote}</p>
			<div data-part="sections"></div>
			<details class="card" data-part="adding">
				<summary>{t.add}</summary>
				<form class="search" data-part="search" aria-label={t.add} autocomplete="off">
					<label for="board-search">{t.search}</label>
					<input id="board-search" type="search" data-part="search-text" maxlength={MAX_NAME} />
					<label for="board-category">{t.category}</label>
					<select id="board-category" data-part="search-category" disabled>
						<option value="">{t.any}</option>
						<RecordCategories {page} />
					</select>
					<button type="submit" data-part="find" disabled>{t.find}</button>
				</form>
				<p class="note">{t.findNote}</p>
				<div class="search" data-part="into-field" hidden>
					<label for="board-into">{t.into}</label>
					<select id="board-into" data-part="into"></select>
				</div>
				<div data-part="found-things" hidden><RecordRows part="found-rows" label="boards" {page} /></div>
			</details>
			<!-- Closed: opening it asks for the ways of all items, whatever is on the board. -->
			<details class="card" data-part="ways">
				<summary>{t.ways}</summary>
				<p data-part="ways-status" role="status"></p>
				<p class="note">{t.waysNote}</p>
				<ul class="results" data-part="way-list"></ul>
			</details>
			<details class="card" data-part="settings">
				<summary>{t.settings}</summary>
				<form class="search" data-part="rename" aria-label={t.name} autocomplete="off">
					<label for="board-rename">{t.name}</label>
					<input id="board-rename" data-part="name" maxlength={MAX_NAME} />
					<button type="submit">{t.rename}</button>
				</form>
				<div class="search"><BoardModes part="mode" {page} /></div>
				<form class="search" data-part="note-form" aria-label={t.note} autocomplete="off">
					<label for="board-note">{t.note}</label>
					<textarea id="board-note" data-part="note" rows="3" maxlength={MAX_NOTE}></textarea>
					<button type="submit">{t.saveNote}</button>
				</form>
				<div data-part="grouping">
					<h3 id="board-groups">{t.groups}</h3>
					<ul class="results" data-part="groups" aria-labelledby="board-groups"></ul>
					<form class="search" data-part="group-form" aria-label={t.addGroup} autocomplete="off">
						<label for="board-group">{t.groupName}</label>
						<input id="board-group" data-part="group-name" maxlength={MAX_NAME} />
						<button type="submit">{t.addGroup}</button>
					</form>
				</div>
				<div class="search">
					<button type="button" data-part="copy">{t.copy}</button>
					<button type="button" data-part="delete">{t.delete}</button>
				</div>
			</details>
		</div>
	</div>
</section>
