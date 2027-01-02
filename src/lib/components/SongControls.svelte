<script lang="ts">
	import type { Messages } from '../messages.ts';

	/** What the script of the player fills and connects. `brief`: one low line, with the rest behind its mark. */
	let { brief = false, m }: { brief?: boolean; m: Messages } = $props();
	const t = $derived(m.songs);
</script>

{#snippet which()}
	<button type="button" data-part="solo" aria-pressed="true">{t.solo}</button>
	<button type="button" data-part="all" aria-pressed="false">{t.all}</button>
{/snippet}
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
		{#if !brief}{@render which()}{/if}
	</div>
	<label class="place"><span><span class={brief ? 'raw' : null}>{t.position}</span> <span data-part="now"></span></span><input type="range" min="0" step="0.1" value="0" data-part="seek" /></label>
	{#if brief}
		<!-- On the card of its own song the script moves it to the details of that. -->
		<details class="fine" data-fine>
			<summary title={t.fine}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h9v2H3zM16 5h5v2h-5zM13 3h2v6h-2zM3 11h3v2H3zM10 11h11v2H10zM7 9h2v6H7zM3 17h11v2H3zM18 17h3v2h-3zM15 15h2v6h-2z" /></svg><span class="raw">{t.fine}</span></summary>
			<div class="steps">{@render which()}</div>
			{@render fine()}
		</details>
	{:else}{@render fine()}{/if}
	<template data-part="row">
		<div class="row"><label><input type="checkbox" /> <span data-name></span></label><select></select><span class="note" role="status"></span></div>
	</template>
</div>

<style>
	:is(.controls, .fine) :is(button, select, input[type='range']) {
		min-height: 2.75rem;
	}
	:is(.controls, .fine) :is(button, select) {
		padding: 0.25rem 1rem;
		border: 1px solid var(--control);
		border-radius: 1.5rem;
		color: var(--text);
		background: var(--button);
	}
	:is(.controls, .fine) input {
		accent-color: var(--go);
	}
	/* Said by a sign too, not only by the colour. */
	:is(.controls, .fine) button[aria-pressed='true'] {
		background: var(--chosen);
	}
	:is(.controls, .fine) button[aria-pressed='true']:not(:focus-visible) {
		outline: none;
	}
	:is(.controls, .fine) button[aria-pressed='true']::before {
		content: '✓ ';
	}
	/* The foot of a list: as low as it can be. */
	.brief:not([hidden]) {
		flex: 4 1 17rem;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		position: relative;
		padding-inline-end: 3.5rem;
	}
	.brief:has(details[open]) {
		flex-basis: 100%;
	}
	.brief .steps {
		margin: 0;
	}
	.brief .place {
		flex: 1 1 9rem;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	/* What it opens has a line of its own below. */
	.brief details[open] {
		flex: 1 0 100%;
		min-width: 0;
		margin-inline-end: -3.5rem;
	}
	/* It stays where it is when it is open, so that a second press closes it. */
	.brief summary {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: 0;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		background: var(--chosen);
		cursor: pointer;
	}
	.brief summary::-webkit-details-marker {
		display: none;
	}
	.brief summary svg {
		width: 1.4rem;
		fill: currentColor;
	}
	.brief .place > span {
		flex: none;
	}
	.brief .place input {
		flex: 1 1 4rem;
		width: 4rem;
		min-width: 3rem;
	}
</style>
