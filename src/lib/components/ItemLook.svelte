<script lang="ts">
	import type { ItemKind } from '../contracts/web.ts';
	import type { ItemSystems } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts, Picture } from '../server/assets/shown.ts';
	import dyes from '../../client/dyes.ts?worker&url';
	import ItemIcon from './ItemIcon.svelte';
	import ModelView from './ModelView.svelte';

	/** The thing itself, large, standing in the place: its picture at once, and over it the model as soon as the device has drawn it. */
	let { id, kind, picture, model, shownOn = null, systems, page }: { id: string; kind: ItemKind; picture: Picture | null; model: ModelFacts | null; shownOn?: string | null; systems?: ItemSystems; page: PageContext } = $props();
</script>

<svelte:head>{#if model}<script type="module" src={dyes}></script>{/if}</svelte:head>
<div class="look" data-look-of={id}>
	<!-- The name stands beside it. -->
	{#if picture}<img class="still" src={picture.path} width={picture.width} height={picture.height} alt="" fetchpriority="high" />{:else if !model}<span class="sign"><ItemIcon {kind} /></span>{/if}
	{#if model}
		<ModelView {id} facts={model} {systems} {page}>
			{#snippet extra()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a page of this site -->
		<a class="dye" href="/{page.locale}/dyes/{id}" data-dye-open="/{page.locale}/dyes/{id}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500c3.500 4.500 6 7.700 6 11a6 6 0 0 1-12 0c0-3.300 2.500-6.500 6-11z" /></svg>{page.m.screen.dye}</a>
			{/snippet}
		</ModelView>
		{#if shownOn}<p class="on">{page.m.models.shownOn(shownOn)}</p>{/if}
		<div data-dye-cost hidden></div>
		<div data-dye-box hidden></div>
	{/if}
</div>

<style>
	.look {
		position: relative;
		height: 100%;
		overflow: clip;
		overscroll-behavior: contain;
		scrollbar-width: none;
	}
	.still,
	.sign {
		position: absolute;
		inset: 0 0 auto;
		display: block;
		width: 100%;
		height: calc(100% - 3.25rem);
		object-fit: contain;
		filter: drop-shadow(0 0.6rem 0.4rem var(--shadow));
	}
	.sign {
		display: grid;
		place-items: center;
	}
	.dye {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 2.75rem;
		padding: 0 1rem 0 0.7rem;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		border: 1px solid var(--control);
		color: var(--ink);
		background: var(--paper);
	}
	.dye:is(:hover, :global([aria-expanded='true'])) {
		background: var(--chosen);
	}
	.dye svg {
		width: 1.3rem;
		fill: currentColor;
	}
	[hidden] {
		display: none;
	}
	[data-dye-cost]:not(:empty) {
		padding: 0.5rem 1rem;
		text-align: start;
		background: var(--paper);
	}
	[data-dye-cost] :global(img) {
		width: 2.25rem;
		height: 2.25rem;
	}
	[data-dye-box] {
		min-height: 45%;
		background: var(--paper);
	}
	.sign :global(svg) {
		width: 9rem;
		fill: var(--paper);
	}
	/* In the corner where the size of a thing stands. Only while the thing is there. */
	.on {
		position: absolute;
		inset: 0.6rem auto auto 0.6rem;
		display: none;
		max-width: 38%;
		text-align: start;
		line-height: 1.35;
		margin: 0;
		padding: 0.15rem 0.9rem;
		border-radius: 1.2rem;
		background: var(--paper);
		pointer-events: none;
	}
	.look:has(:global(canvas[data-shown])) .on {
		display: block;
	}
	.look:has(:global(canvas[data-shown])) .still {
		visibility: hidden;
	}
	:global {
		.look .model.model {
			position: relative;
			height: 100%;
			margin: 0;
			padding: 0;
			border: 0;
			background: none;
			text-align: center;
		}
		/* The tiles below it have the same dyes. */
		.look:has([data-dye-open]:not([hidden])) .model [data-part='dyes'] {
			display: none;
		}
		[data-dyeing] .look {
			background: var(--paper);
		}
		[data-dyeing] .look .model.model {
			height: 50%;
			background: var(--stage);
		}
		.look .model:has(.rest[open]) .window {
			flex: none;
			height: calc(100cqh - 3.25rem);
		}
		/* What opens below the picture then moves the colours down, and lies over none of them. */
		[data-dyeing] .look .model.model:has(.rest[open]),
		[data-dyeing] .look .model:has(.rest[open]) [data-part='stage']:not([hidden]) {
			height: auto;
		}
		[data-dyeing] .look .model:has(.rest[open]) .window.window {
			flex: none;
			height: calc(50cqh - 3.25rem);
		}
		/* A model comes by itself, and who wears it is chosen with the other rare things. */
		.look .model [data-part='close'],
		[data-screen] .look .model:not(:has(.rest[open])) [data-part='stage'] > :not(.window, .bar) {
			display: none;
		}
		[data-dyeing] .look,
		.look:has(.rest[open]) {
			overflow: hidden auto;
		}
		/* Over the picture while there is one: nothing below it moves when it comes and goes. */
		.look .model:has([data-part='stage']:not([hidden])) > [data-part='status'] {
			position: absolute;
			z-index: 1;
			inset: 0.5rem 0 auto;
			width: fit-content;
			margin: 0 auto;
			padding: 0 0.9rem;
			border-radius: 1.2rem;
			background: var(--paper);
			pointer-events: none;
		}
		.look .model:has([data-part='stage']:not([hidden])) > [data-part='status']:not(.waits, :has(> :not(.raw))) {
			background: none;
		}
		.look .model > h2 {
			position: absolute;
			clip-path: inset(50%);
		}
		.look .model [data-part='stage']:not([hidden]) {
			display: flex;
			flex-direction: column;
			height: 100%;
		}
		.look .model canvas {
			width: 100%;
			height: 100%;
			aspect-ratio: auto;
			border: 0;
			background: none;
		}
		.look .model canvas[data-dark] {
			border-radius: 1.6rem;
			background: #1d2336;
		}
		/* It is coming already. */
		.look .model > [data-part='open']:disabled {
			display: none;
		}
		.look .model > [data-part='open'] {
			position: absolute;
			inset: auto 0 4%;
			margin-inline: auto;
			width: fit-content;
			padding-inline: 1.25rem;
			border: 0;
			border-radius: 1.4rem;
			font-weight: 700;
			color: var(--ink);
			background: var(--chosen);
			box-shadow: 0 0.2rem 0 var(--shadow);
		}
		.look .model [data-part='stage'] > :not(.window, .bar) {
			margin-inline: auto;
			padding: 0.5rem 1rem;
			border: 0;
			border-radius: 1.2rem;
			background: var(--paper);
		}
	}
	@media (max-width: 52rem) {
		.still,
		.sign {
			inset: 0;
			height: 100%;
		}
	}
	.look {
		container-type: size;
	}
</style>
