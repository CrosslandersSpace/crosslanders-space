<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PageContext } from '../page-context.ts';

	/** Where the viewer draws, with all that moves the view. `views`: other ways to see the things. `children`: what is chosen about them. */
	let { page, views, children }: { page: Pick<PageContext, 'm'>; views?: Snippet; children: Snippet } = $props();
	const t = $derived(page.m.models);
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

<div data-part="stage" hidden>
	<!-- It takes the arrow keys itself, which screen readers pass on only to an application. -->
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas tabindex="0" role="application" aria-describedby="model-how"></canvas>
	<div class="steps" role="group" aria-label={t.controls}>
		{#each steps as { step, text } (step)}<button type="button" data-step={step}>{text}</button>{/each}
	</div>
	{@render views?.()}
	<p class="note" id="model-how">{t.how}</p>
	{@render children()}
	<fieldset data-part="person" hidden>
		<legend>{t.person}</legend>
		<div data-part="figure"></div>
		<p class="note">{t.personNote}</p>
	</fieldset>
	<button type="button" data-part="close">{t.close}</button>
</div>

<style>
	/* It would be as wide as the longest name in a choice, also where the page is narrower. */
	fieldset {
		min-width: 0;
	}
	canvas:global([data-dark]) {
		background: #1d2336;
	}
</style>
