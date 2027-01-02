<script lang="ts">
	import type { ItemKind } from '../contracts/web.ts';
	import type { ItemSystems } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Look, ModelFacts, Picture } from '../server/assets/shown.ts';
	import dyes from '../../client/dyes.ts?worker&url';
	import ItemIcon from './ItemIcon.svelte';
	import ModelView from './ModelView.svelte';

	/**
	 * The thing itself, large, standing in the place: its picture at once, and over it the model as soon as the device has drawn it.
	 * `looks`: its grades and stages. Each is a small picture that brings its large one, also without a script.
	 */
	let { id, kind, picture, looks = [], model, shownOn = null, systems, page }: { id: string; kind: ItemKind; picture: Picture | null; looks?: Look[]; model: ModelFacts | null; shownOn?: string | null; systems?: ItemSystems; page: PageContext } = $props();
	const t = $derived(page.m.models);
	const nameOf = ({ stage, rarity, number }: Look) => [stage && t.stages[stage], rarity && t.rarities[rarity]].filter(Boolean).join(' · ') || t.formNumber.replace('0', String(number));
	const first = $derived(looks.find((l) => l.usual) ?? looks[0]);
</script>

<svelte:head>{#if model}<script type="module" src={dyes}></script>{/if}</svelte:head>
<div class={['look', { many: looks.length > 0 }]} data-look-of={id}>
	<!-- The name stands beside it. -->
	{#if looks.length > 0}
		<fieldset data-looks>
			<legend class="raw">{page.m.screen.thing}</legend>
			{#each looks as look (look.number)}
				<div class="one">
					<label class={{ said: !first?.usual }}>
						<input type="radio" name="look-{id}" value={look.model ?? ''} checked={look === first} autocomplete="off" />
						<img src={look.small.path} width="44" height="44" alt="" />
						<span class="name">{nameOf(look)}</span>
					</label>
					<!-- Out of sight it is not even loaded. -->
					<img class="still" src={look.large.path} width={look.large.width} height={look.large.height} alt="" loading={look === first ? 'eager' : 'lazy'} fetchpriority={look === first ? 'high' : undefined} />
				</div>
			{/each}
		</fieldset>
	{:else if picture}<img class="still" src={picture.path} width={picture.width} height={picture.height} alt="" fetchpriority="high" />{:else if !model}<span class="sign"><ItemIcon {kind} /></span>{/if}
	{#if model}
		<ModelView {id} facts={model} {systems} {page}>
			{#snippet extra()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a page of this site -->
		<a class="dye" href="/{page.locale}/dyes/{id}" data-dye-open="/{page.locale}/dyes/{id}" title={page.m.screen.dye} hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500c3.500 4.500 6 7.700 6 11a6 6 0 0 1-12 0c0-3.300 2.500-6.500 6-11z" /></svg><span>{page.m.screen.dye}</span></a>
			{/snippet}
		</ModelView>
		{#if shownOn}<p class="on">{page.m.models.shownOn(shownOn)}</p>{/if}
		<div data-dye-cost hidden></div>
		<div data-dye-box hidden></div>
	{/if}
</div>

<style>
	.look {
		/* What stands below the picture: nothing, the buttons of a model, or these and its size. */
		--foot: 0rem;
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
		height: calc(100% - var(--foot));
		object-fit: contain;
		filter: drop-shadow(0 0.6rem 0.4rem var(--shadow));
	}
	.look:has(:global(.model)) {
		--foot: 3.25rem;
	}
	.look:has(:global([data-part='cells']:not([hidden]))) {
		--foot: 4.75rem;
	}
	.many {
		display: flex;
		flex-direction: column;
	}
	/* The row stands below the thing, and below the buttons of a model. It has no place of its own to be measured from: the large pictures fill the part around it. */
	fieldset {
		display: flex;
		flex: none;
		order: 1;
		margin: auto 0 0;
		justify-content: safe center;
		min-width: 0;
		padding: 0;
		border: 0;
		overflow: auto hidden;
		scrollbar-width: none;
	}
	label {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 0.7rem;
		cursor: pointer;
	}
	label:hover {
		background: var(--paper);
	}
	label:has(:checked) {
		background: var(--chosen);
	}
	label:has(:focus-visible) {
		outline: 3px solid var(--ink);
		outline-offset: -3px;
	}
	label > * {
		grid-area: 1 / 1;
	}
	label img {
		width: 2.5rem;
		height: 2.5rem;
		object-fit: contain;
	}
	input {
		opacity: 0;
		cursor: pointer;
	}
	/* Over the middle of the row, so that it is cut off at no side. */
	.name {
		position: absolute;
		z-index: 1;
		inset: auto 0 3rem;
		width: fit-content;
		margin-inline: auto;
		padding: 0.15rem 0.7rem;
		border-radius: 0.8rem;
		color: var(--ink);
		background: var(--paper);
		pointer-events: none;
	}
	label:not(.said, :hover, :has(:focus-visible)) .name,
	.said:not(:has(:checked)):not(:hover) .name {
		clip-path: inset(50%);
	}
	.one:not(:has(:checked)) .still {
		display: none;
	}
	.one .still {
		pointer-events: none;
	}
	.many .still {
		height: calc(100% - var(--foot) - 3.25rem);
	}
	/* Above its buttons too. */
	.many:has(:global(.model)) .name {
		inset-block-end: calc(var(--foot) + 3rem);
	}
	.many :global(.model.model) {
		height: calc(100% - 3.25rem);
	}
	:global([data-dyeing]) fieldset,
	.many:has(:global(.rest[open])) fieldset {
		display: none;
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
	/* Where all of them would need a second row, the drop alone stands for it. */
	@container (max-width: 23rem) {
		.look:has(:global([data-part='lamp']:not([hidden]))) .dye {
			width: 2.75rem;
			padding: 0;
			justify-content: center;
		}
		.look:has(:global([data-part='lamp']:not([hidden]))) .dye span {
			position: absolute;
			clip-path: inset(50%);
		}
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
	/* Beside the button below the thing, never over it. Only while the thing is there. */
	.on {
		position: absolute;
		inset: auto auto 0.35rem 0.6rem;
		display: none;
		max-width: calc(100% - 11.2rem);
		text-align: start;
		font-size: 0.8125rem;
		line-height: 1.3;
		margin: 0;
		padding: 0.25rem 0.7rem;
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
		/* The row of small pictures has the same forms. */
		.look:has([data-looks]) [data-place='form'],
		.look:has([data-looks]) [data-part='forms'] {
			display: none;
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
			height: calc(100cqh - var(--foot));
		}
		/* What opens below the picture then moves the colours down, and lies over none of them. */
		[data-dyeing] .look .model.model:has(.rest[open]),
		[data-dyeing] .look .model:has(.rest[open]) [data-part='stage']:not([hidden]) {
			height: auto;
		}
		[data-dyeing] .look .model:has(.rest[open]) .window.window {
			flex: none;
			height: calc(50cqh - var(--foot));
		}
		/* A model comes by itself, and who wears it is chosen with the other rare things. */
		.look .model [data-part='close'],
		/* On a screen of its own nothing lies over the picture before one asks for it. */
		[data-screen] .look .model:not(:has(.rest[open])) .zooms,
		[data-screen] .look .model:not(:has(.rest[open])) [data-part='stage'] > :not(.window, .measure, .bar) {
			display: none;
		}
		[data-dyeing] .look,
		.look:has(.rest[open]) {
			overflow: hidden auto;
		}
		/* Over the picture from the start, also before the model has a place: nothing moves when it comes and goes. */
		.look .model > [data-part='status'] {
			position: absolute;
			z-index: 1;
			inset: auto 0 calc(var(--foot) + 0.4rem);
			width: fit-content;
			margin: 0 auto;
			padding: 0 0.9rem;
			border-radius: 1.2rem;
			background: var(--paper);
			pointer-events: none;
		}
		.look .model > [data-part='status']:is(.waits, :not(:has(> :not(.raw)))) {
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
			background: var(--night-sky);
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
		.look .model [data-part='stage'] > :not(.window, .measure, .bar) {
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
			inset: 0 0 auto;
		}
		.many:not(:has(:global(.model))) .still {
			height: calc(100% - 2.75rem);
		}
	}
	/* The row of buttons stands at the other end then. */
	.look:has(.on) :global(.bar) {
		justify-content: end;
		margin-inline-end: 0.6rem;
	}
	.look {
		container-type: size;
	}
</style>
