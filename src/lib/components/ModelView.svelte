<script lang="ts">
	import starter from '../../client/look.ts?worker&url';
	import viewer from '../../viewer/view.ts?worker&url';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts } from '../server/assets/shown.ts';

	/** The place of the 3D view. Nothing of it is loaded before the reader asks. */
	let { id, facts, page }: { id: string; facts: ModelFacts; page: PageContext } = $props();
	const t = $derived(page.m.models);
	/** Of the script of the viewer, as it is sent. tests/browser/models.test.ts compares it with the build. */
	const PROGRAM = 140_000;
	/** Nearly all have it, and the note says it for them. */
	const gaps = $derived(facts.differs.filter((d) => d !== 'surface_marks'));
	const steps = $derived([
		{ step: 'left', text: t.left },
		{ step: 'right', text: t.right },
		{ step: 'up', text: t.up },
		{ step: 'down', text: t.down },
		{ step: 'nearer', text: t.nearer },
		{ step: 'farther', text: t.farther },
		{ step: 'reset', text: t.reset }
	]);
</script>

<svelte:head><script type="module" src={starter}></script></svelte:head>
<section
	class="card model"
	aria-labelledby="model-title"
	data-model="/{page.locale}/models/{id}"
	data-viewer={viewer}
	data-loading={t.loading}
	data-failed={t.failed}
	data-no-webgl={t.noWebgl}
	data-ready={t.ready}
	data-original={t.original}
	data-picture={t.picture('{name}')}
	data-places={JSON.stringify(Object.fromEntries((['item', 'accent', 'part-0'] as const).map((p) => [p, t.place(p)])))}
>
	<h2 id="model-title">{t.title}</h2>
	<p data-part="off">{t.off}</p>
	<button type="button" data-part="open" hidden>{t.open(facts.bytes, PROGRAM)}</button>
	<p data-part="status" role="status"></p>
	<div data-part="stage" hidden>
		<canvas tabindex="0" role="img" aria-describedby="model-how"></canvas>
		<div class="steps" role="group" aria-label={t.controls}>
			{#each steps as { step, text } (step)}<button type="button" data-step={step}>{text}</button>{/each}
		</div>
		<p class="note" id="model-how">{t.how}</p>
		<fieldset data-part="dyes" hidden>
			<legend>{t.dyes}</legend>
			<div data-part="places"></div>
			<p class="note">{t.dyeNote}</p>
		</fieldset>
		<button type="button" data-part="close">{t.close}</button>
	</div>
	<p class="note">{facts.sample ? t.invented : t.note}</p>
	{#if gaps.length > 0}<p class="note">{t.gaps(gaps.map((d) => t.differs[d]))}</p>{/if}
</section>
