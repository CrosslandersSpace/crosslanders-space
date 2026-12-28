<script lang="ts">
	import { resolve } from '$app/paths';
	import starter from '../../waystation/start.ts?worker&url';
	import world from '../../waystation/world.ts?worker&url';
	import PlaceIcon from '../../lib/components/PlaceIcon.svelte';
	import SiteSearch from '../../lib/components/SiteSearch.svelte';
	import { messagesFor } from '../../lib/messages.ts';
	import { PLACES } from '../../lib/waystation/places.ts';
	import type { PageProps } from './$types';

	/**
	 * The island. A picture with links that is complete as it comes; the script lays the living scene over the picture.
	 * Where the signs hang is in percent of the picture, from `placeInPicture`: tests/app/waystation.test.ts compares them.
	 */
	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const still = $derived(data.stills.at(-1));
	const to = (path: string) => `${resolve('/[locale]', { locale: data.locale })}/${path}`;
</script>

<svelte:head>
	<title>{m.site}</title>
	<script type="module" src={starter}></script>
</svelte:head>

<div class="waystation" data-waystation data-scenery={data.scenery} data-script={world}>
	<!-- Behind the picture, which fades away when the scene is there. -->
	<canvas aria-hidden="true"></canvas>
	<div class="frame" data-part="frame">
		<div class="picture" data-part="picture">
			{#if still}<img src={still.path} srcset={data.stills.map((s) => `${s.path} ${s.width}w`).join(', ')} sizes="max(100vw, 178vh)" width={still.width} height={still.height} alt="" fetchpriority="high" />{/if}
			<nav aria-label={m.waystation.places}>
				<ul>
					{#each PLACES as { id, path, title, line } (id)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `to` resolves the language -->
						<li class="sign {id}"><a href={to(path)} data-place={id}><PlaceIcon {id} /><b>{title[text.language]}</b><small>{line[text.language]}</small></a></li>
					{/each}
				</ul>
			</nav>
		</div>
	</div>
	<div class="hello">
		<h1>{m.waystation.hello}</h1>
		<p>{m.waystation.what}</p>
	</div>
	<div class="ask">
		{#if data.outage}<p class="note">{m.outage[data.outage]}</p>{/if}
		<SiteSearch locale={data.locale} {m} compact />
		<nav class="quick" aria-label={m.waystation.quick}>
			<ul>
				{#each PLACES as { id, path, title } (id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `to` resolves the language -->
					<li><a href={to(path)}><PlaceIcon {id} />{title[text.language]}</a></li>
				{/each}
			</ul>
		</nav>
	</div>
</div>

<style>
	.waystation {
		position: relative;
		height: calc(100svh - var(--above));
		min-height: 34rem;
		overflow: hidden;
		/* The first colour is the one around the white words, for where the rest is not drawn. */
		background: #0e4f86 linear-gradient(#3aa0ee, #7accf8 40%, #d9f4fb 62%, #a5c66a 66%);
	}
	/* On a narrow screen the island is wider than the window, and a finger moves it. */
	.frame {
		position: absolute;
		inset: 0;
		overflow: auto hidden;
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		container-type: size;
	}
	.picture {
		position: relative;
		width: max(100cqw, 177.78cqh);
		aspect-ratio: 16 / 9;
		/* On a very wide screen the sky and the front lawn are cut, not the island. */
		top: 50%;
		translate: 0 -50%;
	}
	.picture img,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	canvas {
		visibility: hidden;
	}
	.waystation:global([data-alive]) canvas {
		visibility: visible;
	}
	.waystation:global([data-alive]) img {
		opacity: 0;
	}
	ul {
		display: contents;
	}
	.sign {
		position: absolute;
		translate: -50% -100%;
	}
	.waystation:global([data-near]) :is(.sign, .hello, .ask) {
		opacity: 0;
	}
	.sign a {
		display: grid;
		grid-template-columns: auto auto;
		column-gap: 0.55rem;
		align-items: center;
		padding: 0.45rem 1rem 0.5rem 0.75rem;
		border-radius: 1.15rem;
		white-space: nowrap;
		text-decoration: none;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.25rem 0 var(--shadow);
	}
	.sign a::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: -0.5rem;
		margin-left: -0.5rem;
		border: 0.5rem solid transparent;
		border-top-color: var(--paper);
		border-bottom: 0;
	}
	.sign:is(:hover, :focus-within) {
		z-index: 1;
	}
	.sign a:is(:hover, :focus-visible) {
		translate: 0 -0.2rem;
		background: #fff;
	}
	.waystation :global(svg) {
		width: 1.8rem;
		fill: var(--go);
	}
	.sign :global(svg) {
		grid-row: 1 / 3;
	}
	b {
		font-size: 1.05rem;
		line-height: 1.3;
	}
	small {
		font-size: 0.78rem;
		line-height: 1.35;
		color: var(--ink-quiet);
	}
	.world {
		left: 44.1%;
		top: 65.9%;
	}
	.start {
		left: 64.2%;
		top: 67.3%;
	}
	.items {
		left: 39.5%;
		top: 50.8%;
	}
	.furniture {
		left: 9.6%;
		top: 63.3%;
	}
	.fashion {
		left: 78.1%;
		top: 62.2%;
	}
	.photos {
		left: 68.7%;
		top: 45.1%;
	}
	.questions {
		left: 92.5%;
		top: 61.3%;
	}
	.songs {
		left: 52.5%;
		top: 58.1%;
	}
	.hello {
		position: absolute;
		top: var(--place-top);
		inset-inline: 0;
		text-align: center;
		color: #fff;
		pointer-events: none;
		text-shadow: 0 0 0.6rem #0e4f86, 0 0 0.2rem #0e4f86, 0 1px 0.15rem #0e4f86;
	}
	h1 {
		margin: 0;
		font-size: clamp(1.4rem, 2.6vw, 2.2rem);
	}
	.hello p {
		margin: 0.1rem 0 0;
		font-weight: 700;
	}
	.ask {
		position: absolute;
		left: 50%;
		bottom: 1.5rem;
		translate: -50%;
		width: min(27rem, 100% - 2rem);
	}
	.quick {
		display: none;
	}
	@media (max-width: 52rem) {
		.hello {
			padding-inline: 1rem;
			text-align: start;
		}
		.hello p {
			font-size: 0.9rem;
		}
		.sign a {
			padding: 0.25rem 0.7rem 0.3rem 0.5rem;
			column-gap: 0.35rem;
		}
		.sign small {
			display: none;
		}
		.sign b {
			font-size: 0.88rem;
		}
		.sign :global(svg) {
			grid-row: 1;
			width: 1.25rem;
		}
		.ask {
			bottom: 0.75rem;
			width: 100%;
			padding-inline: 1rem;
		}
		.quick {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(4.4rem, 1fr));
			gap: 0.35rem;
			margin-top: 0.5rem;
		}
		.quick a {
			display: grid;
			justify-items: center;
			align-content: center;
			gap: 0.1rem;
			height: 100%;
			min-height: 3.4rem;
			padding: 0.25rem;
			border-radius: 0.9rem;
			text-align: center;
			font-size: 0.75rem;
			line-height: 1.2;
			/* Not in the middle of a word, where the browser knows the words. */
			word-break: auto-phrase;
			font-weight: 700;
			text-decoration: none;
			color: var(--ink);
			background: var(--paper);
			box-shadow: 0 0.2rem 0 var(--shadow);
		}
		.quick :global(svg) {
			width: 1.3rem;
		}
	}
	/* Without the living scene the picture itself comes nearer. */
	@media (prefers-reduced-motion: no-preference) {
		.picture {
			transition: scale 0.32s ease-in;
		}
		.sign {
			transition: opacity 0.2s;
		}
		.sign a {
			transition: translate 0.15s;
		}
		.waystation:global([data-alive]) img {
			transition: opacity 0.6s;
		}
		.waystation:global([data-near]:not([data-alive])) .picture {
			scale: 2.2;
		}
		.waystation:global([data-near='world']) .picture { transform-origin: 44% 72%; }
		.waystation:global([data-near='start']) .picture { transform-origin: 64% 74%; }
		.waystation:global([data-near='items']) .picture { transform-origin: 39% 56%; }
		.waystation:global([data-near='furniture']) .picture { transform-origin: 9% 72%; }
		.waystation:global([data-near='fashion']) .picture { transform-origin: 78% 72%; }
		.waystation:global([data-near='photos']) .picture { transform-origin: 68% 56%; }
		.waystation:global([data-near='questions']) .picture { transform-origin: 93% 68%; }
		.waystation:global([data-near='songs']) .picture { transform-origin: 52% 64%; }
	}
	@media print {
		.frame {
			display: none;
		}
	}
</style>
