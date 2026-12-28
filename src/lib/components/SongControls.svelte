<script lang="ts">
	import type { Messages } from '../messages.ts';

	/** What the script of the player fills and connects. `brief`: at first only what everybody needs. */
	let { brief = false, m }: { brief?: boolean; m: Messages } = $props();
	const t = $derived(m.songs);
</script>

{#snippet fine()}
	<label>{t.volume} <span data-part="loud">100%</span><input type="range" min="0" max="100" step="5" value="100" data-part="volume" /></label>
	<label>{t.speed} <span data-part="rate">100%</span><input type="range" min="50" max="150" step="5" value="100" data-part="speed" /></label>
	<fieldset>
		<legend>{t.partsTitle}</legend>
		<div data-part="rows"></div>
	</fieldset>
{/snippet}
<div class={brief ? 'controls brief' : 'controls'} data-part="player" hidden>
	<div class="steps">
		<button type="button" data-part="play">{t.play}</button>
		<button type="button" data-part="solo" aria-pressed="true">{t.solo}</button>
		<button type="button" data-part="all" aria-pressed="false">{t.all}</button>
	</div>
	<label class="place"><span>{t.position} <span data-part="now"></span></span><input type="range" min="0" step="0.1" value="0" data-part="seek" /></label>
	{#if brief}<details><summary>{t.fine}</summary>{@render fine()}</details>{:else}{@render fine()}{/if}
	<template data-part="row">
		<div class="row"><label><input type="checkbox" /> <span data-name></span></label><select></select><span class="note" role="status"></span></div>
	</template>
</div>

<style>
	.controls :is(button, select, input[type='range']) {
		min-height: 2.75rem;
	}
	.controls :is(button, select) {
		padding: 0.25rem 1rem;
		border: 1px solid var(--control);
		border-radius: 1.5rem;
		color: var(--text);
		background: var(--button);
	}
	.controls input {
		accent-color: var(--go);
	}
	/* Said by a sign too, not only by the colour. */
	.controls button[aria-pressed='true'] {
		background: var(--chosen);
	}
	.controls button[aria-pressed='true']:not(:focus-visible) {
		outline: none;
	}
	.controls button[aria-pressed='true']::before {
		content: '✓ ';
	}
	/* The foot of a list: as low as it can be. */
	.brief .steps {
		margin: 0;
	}
	.brief .place {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.brief .place > span {
		flex: none;
	}
	.brief .place input {
		flex: 1 1 6rem;
		min-width: 4rem;
	}
</style>
