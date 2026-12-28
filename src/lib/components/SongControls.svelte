<script lang="ts">
	import type { PageContext } from '../page-context.ts';

	/** What the script of the player fills and connects. `brief`: at first only what everybody needs. */
	let { brief = false, page }: { brief?: boolean; page: PageContext } = $props();
	const t = $derived(page.m.songs);
</script>

{#snippet fine()}
	<label>{t.speed} <span data-part="rate">100%</span><input type="range" min="50" max="150" step="5" value="100" data-part="speed" /></label>
	<fieldset>
		<legend>{t.partsTitle}</legend>
		<div data-part="rows"></div>
	</fieldset>
{/snippet}
<div data-part="player" hidden>
	<div class="steps">
		<button type="button" data-part="play">{t.play}</button>
		<button type="button" data-part="solo" aria-pressed="true">{t.solo}</button>
		<button type="button" data-part="all" aria-pressed="false">{t.all}</button>
	</div>
	<label>{t.position} <span data-part="now"></span><input type="range" min="0" step="0.1" value="0" data-part="seek" /></label>
	<label>{t.volume} <span data-part="loud">100%</span><input type="range" min="0" max="100" step="5" value="100" data-part="volume" /></label>
	{#if brief}<details><summary>{t.fine}</summary>{@render fine()}</details>{:else}{@render fine()}{/if}
	<template data-part="row">
		<div class="row"><label><input type="checkbox" /> <span data-name></span></label><select></select><span class="note" role="status"></span></div>
	</template>
</div>
