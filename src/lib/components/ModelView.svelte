<script lang="ts">
	import starter from '../../client/look.ts?worker&url';
	import viewer from '../../viewer/view.ts?worker&url';
	import { PROGRAM, viewerWords } from '../messages-models.ts';
	import type { ItemSystems } from '../contracts/systems.ts';
	import { linesOf, placeOf } from '../models/footprint.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts } from '../server/assets/shown.ts';
	import ClaimState from './ClaimState.svelte';
	import ModelStage from './ModelStage.svelte';

	/** The place of the 3D view. Nothing of it is loaded before the reader asks. */
	let { id, facts, systems = {}, page }: { id: string; facts: ModelFacts; systems?: ItemSystems; page: PageContext } = $props();
	const t = $derived(page.m.models);
	/** Nearly all have it, and the note says it for them. */
	/** Of what is worn nothing is said: it takes no place. */
	const sizes = $derived(facts.worn ? [] : (systems.footprint?.value?.sizes ?? []));
	const place = $derived(placeOf(systems));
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
	<button type="button" data-part="open" hidden>{t.open(facts.bytes, PROGRAM)}</button>
	<p data-part="status" role="status"></p>
	<ModelStage {page}>
		{#snippet views()}
			<div class="steps" role="group" aria-label={t.sizes}>
				{#if facts.beside}
					<button type="button" data-size="near" aria-pressed="true">{t.near}</button>
					<button type="button" data-size="same" aria-pressed="false">{t.same(facts.beside)}</button>
				{/if}
				{#if place.cells}<button type="button" data-part="cells" aria-pressed="true">{t.showCells}</button>{/if}
				{#if facts.lamp}<button type="button" data-part="dark" aria-pressed="false">{t.dark}</button>{/if}
				{#if facts.lamp === 'switch'}<button type="button" data-part="lamp" aria-pressed="true" hidden>{t.lamp}</button>{/if}
			</div>
			{#if sizes.length > 0}
				<p>
					{sizes.map((s) => t.cells(s.width, s.depth, s.height)).join(' / ')}
					<ClaimState claim={systems.footprint!} {page} />
				</p>
				<p class="note">{t.cellNote}{#if sizes.length > 1}{page.m.systems.space}{t.severalCells}{:else if linesOf(place.held, sizes[0]!).length === 0}{page.m.systems.space}{t.noGrid}{/if}</p>
			{/if}
			{#if facts.lamp}<p class="note" data-part="dark-note" hidden>{t.darkNote}</p>{/if}
			{#if facts.beside}<p class="note" data-part="same-note" hidden>{t.sameNote}</p>{/if}
		{/snippet}
		<div data-part="forms" hidden></div>
		<fieldset data-part="dyes" hidden>
			<legend>{t.dyes}</legend>
			<div data-part="places"></div>
			<p class="note">{t.dyeNote}</p>
			<p class="note" data-part="accent" hidden>{t.accent}</p>
		</fieldset>
	</ModelStage>
	<p class="note">{facts.sample ? t.invented : t.note}</p>
	{#if gaps.length > 0}<p class="note">{t.gaps(gaps.map((d) => t.differs[d]))}</p>{/if}
</section>

<style>
	/* It would be as wide as the longest name in a choice, also where the page is narrower. */
	fieldset {
		min-width: 0;
	}
	/* The script changes it: in the page as it comes some are not pressed. */
	.steps :global([aria-pressed='true']) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 3px var(--ink);
	}
</style>
