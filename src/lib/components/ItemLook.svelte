<script lang="ts">
	import type { ItemKind } from '../contracts/web.ts';
	import type { ItemSystems } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ModelFacts, Picture } from '../server/assets/shown.ts';
	import ItemIcon from './ItemIcon.svelte';
	import ModelView from './ModelView.svelte';

	/** The thing itself, large, standing in the place: its picture at once, and over it the model as soon as the device has drawn it. */
	let { id, kind, picture, model, systems, page }: { id: string; kind: ItemKind; picture: Picture | null; model: ModelFacts | null; systems?: ItemSystems; page: PageContext } = $props();
</script>

<div class="look" data-look-of={id}>
	<!-- The name stands beside it. -->
	{#if picture}<img class="still" src={picture.path} width={picture.width} height={picture.height} alt="" fetchpriority="high" />{:else if !model}<span class="sign"><ItemIcon {kind} /></span>{/if}
	{#if model}<ModelView {id} facts={model} {systems} {page} />{/if}
</div>

<style>
	.look {
		position: relative;
		height: 100%;
		overflow: hidden auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		/* A round floor, so that the thing stands somewhere. */
		background: radial-gradient(ellipse 38% 11% at 50% 78%, var(--shadow) 0 60%, transparent 100%) no-repeat;
	}
	.still,
	.sign {
		position: absolute;
		inset: 6% 0 auto;
		display: block;
		width: 100%;
		height: min(66%, 32rem);
		object-fit: contain;
		filter: drop-shadow(0 0.6rem 0.4rem var(--shadow));
	}
	.sign {
		display: grid;
		place-items: center;
	}
	.sign :global(svg) {
		width: 9rem;
		fill: var(--paper);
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
		.look .model > h2 {
			position: absolute;
			clip-path: inset(50%);
		}
		.look .model [data-part='stage']:not([hidden]) {
			display: flex;
			flex-direction: column;
			height: 100%;
		}
		.look .model .window {
			flex: 1 0 70%;
			min-height: 0;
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
		.look .model [data-part='stage'] > :not(.window, .choices) {
			margin-inline: auto;
			padding: 0.5rem 1rem;
			border: 0;
			border-radius: 1.2rem;
			background: var(--paper);
		}
	}
	@media (max-width: 52rem) {
		:global(.look .model .window) {
			flex-basis: calc(100% - 3.25rem);
		}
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
