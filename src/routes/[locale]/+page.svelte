<script lang="ts">
	import { resolve } from '$app/paths';
	import starter from '../../waystation/start.ts?worker&url';
	import world from '../../waystation/world.ts?worker&url';
	import ArticleShelf from '../../lib/components/ArticleShelf.svelte';
	import ItemShelf from '../../lib/components/ItemShelf.svelte';
	import PlaceIcon from '../../lib/components/PlaceIcon.svelte';
	import QuestionShelf from '../../lib/components/QuestionShelf.svelte';
	import SiteSearch from '../../lib/components/SiteSearch.svelte';
	import SongShelf from '../../lib/components/SongShelf.svelte';
	import StepShelf from '../../lib/components/StepShelf.svelte';
	import { messagesFor } from '../../lib/messages.ts';
	import type { StillFile } from '../../lib/server/assets/waystation.ts';
	import { PLACES } from '../../lib/waystation/places.ts';
	import { SET_NAMES } from '../../lib/waystation/sets.ts';
	import { FOLK, TALK } from '../../lib/waystation/talk.ts';
	import type { PageProps } from './$types';

	/**
	 * The island. A picture with links that is complete as it comes; the script lays the living scene over the picture.
	 * A sign opens its place on the page itself, by its address: the island comes nearer and a resident speaks. Without a
	 * script a picture of the place comes instead. From there it goes on to the full pages, which the menu has too.
	 * Where the signs hang is in percent of the picture, from `placeInPicture`: tests/app/waystation.test.ts compares them.
	 */
	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const still = $derived(data.stills.at(-1));
	const to = (path: string) => `${resolve('/[locale]', { locale: data.locale })}/${path}`;
	const l = $derived(text.language);
	const places = $derived(PLACES.map(({ id, title }) => ({ id, title, near: data.near[id], ...TALK[id] })));
	const srcset = (stills: StillFile[]) => stills.map((s) => `${s.path} ${s.width}w`).join(', ');
</script>

<svelte:head>
	<title>{m.site}</title>
	<script type="module" src={starter}></script>
</svelte:head>

<div class="waystation" id="island" data-waystation data-scenery={data.scenery} data-script={world}>
	<!-- Behind the picture, which fades away when the scene is there. -->
	<canvas aria-hidden="true"></canvas>
	<div class="frame" data-part="frame">
		<div class="picture" data-part="picture">
			{#if still}<img src={still.path} srcset={srcset(data.stills)} sizes="max(100vw, 178vh)" width={still.width} height={still.height} alt="" fetchpriority="high" />{/if}
			<nav aria-label={m.waystation.places}>
				<ul>
					{#each PLACES as { id, title, line } (id)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on this page -->
						<li class="sign {id}" data-sign={id}><a href="#{id}"><PlaceIcon {id} /><b>{title[text.language]}</b><small>{line[text.language]}</small></a></li>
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
				{#each PLACES as { id, title } (id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on this page -->
					<li><a href="#{id}"><PlaceIcon {id} />{title[text.language]}</a></li>
				{/each}
			</ul>
		</nav>
	</div>
	{#each places as { id, title, who, hi, asks = [], folk, doors, near } (id)}
		<section {id} class="place" tabindex="-1" aria-labelledby="{id}-title">
			{#if near.length > 0}<img class="near" src={near.at(-1)!.path} srcset={srcset(near)} sizes="max(100vw, 178vh)" width={near.at(-1)!.width} height={near.at(-1)!.height} alt="" loading="lazy" />{/if}
			<h2 id="{id}-title" class="raw">{title[l]}</h2>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on this page -->
			<a class="back" href="#island" aria-label={m.waystation.back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4 12 10 18 4 20 6 14 12 20 18 18 20 12 14 6 20 4 18 10 12 4 6z" /></svg></a>
			<div class="speech">
				<div class="says hi"><b>{who[l]}</b><p>{hi[l]}</p></div>
				{#each asks as { answer }, i (i)}
					<div class="says" id="{id}-{i + 1}" tabindex="-1"><b>{who[l]}</b><p>{answer[l]}</p><small>{m.waystation.own}</small></div>
				{/each}
				{#if folk}
					<div class="says" id="{id}-who" tabindex="-1"><b>{who[l]}</b><p>{folk.answer[l]}</p></div>
					{#each FOLK as { who: one, about }, i (i)}
						<div class="says" id="{id}-who-{i + 1}" tabindex="-1"><b>{one[l]}</b><p>{about[l]}</p><small>{m.waystation.own}</small></div>
					{/each}
				{/if}
				{#if id === 'furniture'}
					<div class="swap" data-part="swap" data-language={l} role="group" aria-label={m.waystation.sets} hidden>
						<button type="button" data-step="-1" aria-label={m.waystation.setBefore}>‹</button><b data-part="set" aria-live="polite">{SET_NAMES.wild[l]}</b><button type="button" data-step="1" aria-label={m.waystation.setNext}>›</button>
					</div>
				{/if}
				{#if id === 'world'}<ArticleShelf locale={data.locale} {m} />{/if}
				{#if id === 'start'}<StepShelf locale={data.locale} who={who[l]} {m} />{/if}
				{#if id === 'songs'}<SongShelf locale={data.locale} {m} />{/if}
				{#if id === 'questions'}<QuestionShelf locale={data.locale} {m} />{/if}
				{#if id === 'items'}<ItemShelf locale={data.locale} {m} open={doors[0]!.words[l]} />{:else}
				<ul class="asks">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- on this page, and `to` resolves the language -->
					{#each asks as { ask }, i (i)}<li><a href="#{id}-{i + 1}" data-ask>{ask[l]}</a></li>{/each}
					{#if folk}<li><a href="#{id}-who" data-ask>{folk.ask[l]}</a></li>{/if}
					{#each doors as { path, words } (path)}<li><a class="door" href={to(path)}>{words[l]}</a></li>{/each}
				</ul>
				{/if}
				{#if folk}
					<ul class="asks folk">
						{#each FOLK as { who: one }, i (i)}<li><a href="#{id}-who-{i + 1}" data-ask>{one[l]}</a></li>{/each}
						<li><a class="door" href="#{id}">{m.waystation.others}</a></li>
					</ul>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
			</div>
		</section>
	{/each}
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
	/* One place is open: nothing else speaks, and nothing else can be reached with the keyboard. */
	.waystation:has(.place:target, .place :target) > :is(.hello, .ask),
	.waystation:has(.place:target, .place :target) .sign {
		visibility: hidden;
		opacity: 0;
	}
	.place {
		position: absolute;
		inset: 0;
		display: none;
		pointer-events: none;
		outline: none;
		scroll-margin-top: 100vh;
	}
	.place:is(:target, :has(:target)) {
		display: block;
	}
	/* The footer says what the lines of the header say, and an open place needs the room. The mark of the test site is none of them. */
	:global(.shell:has(.place:is(:target, :has(:target))) > header > p) {
		display: none;
	}
	.near {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.waystation:global([data-alive]) .near {
		display: none;
	}
	.back {
		position: absolute;
		inset-inline-end: clamp(0.75rem, 2vw, 1.5rem);
		top: var(--place-top);
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
		pointer-events: auto;
	}
	.speech {
		position: absolute;
		left: 50%;
		bottom: 1.5rem;
		translate: -50%;
		display: grid;
		justify-items: center;
		gap: 0.85rem;
		width: min(50rem, 100% - 1.5rem);
	}
	/* A full shelf takes what the window leaves, and scrolls in itself. The script knows how high the header is, which this only guesses. */
	.speech:has(> :global([data-shelf]:not([hidden]))) {
		display: flex;
		flex-direction: column;
		align-items: center;
		max-height: calc(100svh - var(--above) - var(--place-top) - 2.25rem);
	}
	.speech:has(:global([data-part='bar']:not([hidden]))) > .hi {
		display: none;
	}
	/* The quest stands in the words of the resident. */
	.speech:has(> :global([data-shelf='start'] > [data-part='filled']:not([hidden]))) > .hi {
		display: none;
	}
	/* Beside a quest or an article the questions stand back, and an answer has the room to itself. */
	.speech:has(> :global(:is([data-shelf='start'], [data-shelf='world']):not([hidden]))) > .asks:not(.folk) {
		max-height: 6.6rem;
		overflow-y: auto;
		padding-block-end: 0.25rem;
	}
	.speech:has(.says:target) > :global(:is([data-shelf='start'], [data-shelf='world'])) {
		display: none;
	}
	.speech > * {
		flex: none;
	}
	/* The shelves are components of their own, so this has to reach them too: a press would go through them to the scene. */
	.speech > :global(*) {
		pointer-events: auto;
	}
	.says {
		width: 100%;
		padding: 1.2rem 1.6rem 1.3rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
		outline: none;
		scroll-margin-top: 100vh;
	}
	.says b {
		display: table;
		margin: -2.2rem 0 0.4rem -0.3rem;
		padding: 0.15rem 1rem;
		border-radius: 1.2rem;
		font-size: 0.95rem;
		color: var(--on-dark);
		background: var(--go);
	}
	.says p {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.55;
		word-break: auto-phrase;
		text-wrap: pretty;
	}
	.says small {
		display: block;
		margin-top: 0.3rem;
	}
	/* The greeting stays until something is asked, and one answer is there at a time. */
	.says:not(.hi, :target),
	.speech:has(.says:target) > .hi,
	.folk {
		display: none;
	}
	.asks:not(.folk),
	.speech:has([id*='-who']:target) > .folk {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	.speech:has([id*='-who']:target) > .asks:not(.folk) {
		display: none;
	}
	.asks li {
		margin: 0;
	}
	.asks a {
		display: grid;
		place-items: center;
		/* Also a name of two letters is as wide as a finger. */
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0.4rem 1.1rem;
		border-radius: 1.5rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	.asks a:hover,
	.swap button:hover,
	.back:hover {
		background: var(--chosen);
	}
	.asks a:global([aria-current]) {
		color: var(--on-dark);
		background: var(--ink);
	}
	.asks .door {
		color: var(--on-dark);
		background: var(--go);
	}
	.asks .door:hover {
		color: var(--ink);
	}
	.swap {
		display: flex;
		align-items: center;
		padding: 0.35rem;
		border-radius: 2.2rem;
		background: var(--paper);
		box-shadow: 0 0.25rem 0 var(--shadow);
	}
	.swap[hidden] {
		display: none;
	}
	.swap b {
		min-width: 15rem;
		word-break: auto-phrase;
		padding-inline: 0.75rem;
		text-align: center;
	}
	.swap button {
		flex: none;
		width: 3rem;
		height: 3rem;
		border: 0;
		border-radius: 50%;
		font-size: 1.6rem;
		line-height: 1;
		color: var(--ink);
		background: var(--chosen);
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
		/* With the mark of the test site above it, it still ends with the window of a small phone. */
		.waystation {
			min-height: 31rem;
		}
		.speech:has(> :global([data-shelf='world'] > [data-part='filled']:not([hidden]))) > .hi {
			display: none;
		}
		.speech {
			bottom: 0.75rem;
			gap: 0.6rem;
		}
		.speech:has(> :global([data-shelf]:not([hidden]))) {
			max-height: calc(100svh - var(--above) - var(--place-top) - 1.1rem);
		}
		.says {
			max-height: 34svh;
			overflow-y: auto;
			padding: 0.8rem 1.1rem 0.9rem;
		}
		.says b {
			margin: 0 0 0.3rem -0.3rem;
		}
		.says p {
			font-size: 1.05rem;
		}
		.asks {
			max-height: 33svh;
			overflow-y: auto;
			padding-block-end: 0.2rem;
		}
		.speech:has(> :global(:is([data-shelf='start'], [data-shelf='world']):not([hidden]))) > .asks:not(.folk) {
			max-height: clamp(3.1rem, 16svh, 6.6rem);
			/* Where both have no room, the questions give way first. */
			flex: 0 100 auto;
			min-height: 3.1rem;
		}
		.asks a {
			padding: 0.3rem 0.8rem;
			font-size: 0.88rem;
		}
		.swap b {
			min-width: 10rem;
		}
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
	@media (prefers-reduced-motion: no-preference) {
		.sign a {
			transition: translate 0.15s;
		}
		.waystation:global([data-alive]) img {
			transition: opacity 0.6s;
		}
		/* The words come while the island is still on its way. */
		.speech,
		.back {
			animation: come 0.35s 0.25s backwards;
		}
		.near {
			animation: nearer 0.5s ease-out;
		}
		@keyframes come {
			from {
				opacity: 0;
			}
		}
		@keyframes nearer {
			from {
				opacity: 0;
				scale: 0.8;
			}
		}
	}
	@media print {
		.frame {
			display: none;
		}
	}
</style>
