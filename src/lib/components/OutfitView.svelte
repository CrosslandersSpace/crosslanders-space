<script lang="ts">
	import viewer from '../../viewer/view.ts?worker&url';
	import { viewerWords } from '../messages-models.ts';
	import type { PageContext } from '../page-context.ts';
	import ModelStage from './ModelStage.svelte';

	/** The open board for an outfit, or an outfit from an address, on a figure. The script of the records fills it in. */
	let { sample, page }: { sample: boolean; page: PageContext } = $props();
	const t = $derived(page.m.models);
	const o = $derived(page.m.boards.outfit);
</script>

<section class="card model" aria-labelledby="outfit-title" data-outfit="/{page.locale}/models" data-viewer={viewer} data-picture={o.picture} {...viewerWords(t)} hidden>
	<h2 id="outfit-title" tabindex="-1">{o.title}</h2>
	<p data-part="from"></p>
	<ul data-part="named"></ul>
	<button type="button" data-part="keep" hidden>{o.keep}</button>
	<button type="button" data-part="open">{o.open}</button>
	<p data-part="status" role="status"></p>
	<ModelStage {page}>
		<fieldset>
			<legend>{o.worn}</legend>
			<div data-part="pieces"></div>
			<p class="note">{o.wornNote}</p>
		</fieldset>
		<div class="search">
			<button type="button" data-part="share">{o.share}</button>
			<div data-part="address" hidden>
				<label for="outfit-address">{o.address}</label>
				<input id="outfit-address" readonly />
			</div>
		</div>
		<p data-part="shared" role="status"></p>
		<p class="note">{o.shareNote}</p>
	</ModelStage>
	<p class="note">{o.note}</p>
	<p class="note">{sample ? t.invented : t.note}</p>
</section>
