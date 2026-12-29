<script lang="ts">
	import starter from '../../client/look.ts?worker&url';
	import viewer from '../../viewer/view.ts?worker&url';
	import { viewerWords } from '../messages-models.ts';
	import type { Snippet } from 'svelte';
	import type { ItemSystems } from '../contracts/systems.ts';
	import { viewsOf } from '../models/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts } from '../server/assets/shown.ts';
	import ModelNotes from './ModelNotes.svelte';
	import ModelStage from './ModelStage.svelte';
	import ModelViews from './ModelViews.svelte';

	/** The place of the 3D view. Nothing of it is loaded before the reader asks. */
	let { id, facts, systems, extra, page }: { id: string; facts: ModelFacts; systems?: ItemSystems; /** One more button beside the views. */ extra?: Snippet; page: PageContext } = $props();
	const t = $derived(page.m.models);
	const other = $derived(viewsOf(facts, systems, page.m));
	/** Nearly all have it, and the note says it for them. */
	const gaps = $derived(facts.differs.filter((d) => d !== 'surface_marks'));
</script>

<svelte:head><script type="module" src={starter}></script></svelte:head>
<section
	class="card model"
	aria-labelledby="model-title"
	data-model="/{page.locale}/models/{id}"
	data-viewer={viewer}
	data-picture={t.picture('{name}')}
	{...viewerWords(t)}
>
	<h2 id="model-title">{t.title}</h2>
	<p data-part="off">{t.off}</p>
	<button type="button" data-part="open" hidden>{t.open}</button>
	<p data-part="status" role="status"></p>
	<ModelStage {page} quiet {extra}>
		{#snippet views()}<ModelViews views={other} m={page.m} />{/snippet}
		{#snippet size()}<p data-part="size" hidden>{other.size}</p>{/snippet}
		{#snippet notes()}
			<ModelNotes views={other} m={page.m} />
			<p class="note" data-part="dye-note" hidden>{t.dyeNote}</p>
			<p class="note" data-part="accent" hidden>{t.accent}</p>
			<p class="note">{facts.sample ? t.invented : t.note}</p>
			{#if gaps.length > 0}<p class="note">{t.gaps(gaps.map((d) => t.differs[d]))}</p>{/if}
		{/snippet}
		<div data-part="forms" hidden></div>
		<fieldset data-part="dyes" hidden>
			<legend>{t.dyes}</legend>
			<div data-part="places"></div>
		</fieldset>
	</ModelStage>
</section>

<style>
	/* It would be as wide as the longest name in a choice, also where the page is narrower. */
	fieldset {
		min-width: 0;
	}
</style>
