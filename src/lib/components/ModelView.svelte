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
	const words = $derived({
		...Object.fromEntries((['item', 'accent', 'part-0'] as const).map((p) => [p, t.place(p)])),
		poses: t.pose, pose: t.poseNumber, 'pose-stand': t.stand, 'pose-walk': t.walk, 'pose-open': t.open_arms, 'pose-hip': t.hip, 'pose-peace': t.peace, 'pose-sit': t.sit, skin: t.skin, tone: t.tone
	});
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
	data-places={JSON.stringify(words)}
>
	<h2 id="model-title">{t.title}</h2>
	<p data-part="off">{t.off}</p>
	<button type="button" data-part="open" hidden>{t.open(facts.bytes, PROGRAM)}</button>
	<p data-part="status" role="status"></p>
	<div data-part="stage" hidden>
		<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
		<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
		<canvas tabindex="0" role="application" aria-describedby="model-how"></canvas>
		<div class="steps" role="group" aria-label={t.controls}>
			{#each steps as { step, text } (step)}<button type="button" data-step={step}>{text}</button>{/each}
		</div>
		<p class="note" id="model-how">{t.how}</p>
		<fieldset data-part="dyes" hidden>
			<legend>{t.dyes}</legend>
			<div data-part="places"></div>
			<p class="note">{t.dyeNote}</p>
			<p class="note" data-part="accent" hidden>{t.accent}</p>
		</fieldset>
		<fieldset data-part="person" hidden>
			<legend>{t.person}</legend>
			<div data-part="figure"></div>
			<p class="note">{t.personNote}</p>
		</fieldset>
		<button type="button" data-part="close">{t.close}</button>
	</div>
	<p class="note">{facts.sample ? t.invented : t.note}</p>
	{#if gaps.length > 0}<p class="note">{t.gaps(gaps.map((d) => t.differs[d]))}</p>{/if}
</section>
