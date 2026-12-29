<script lang="ts">
	import { resolve } from '$app/paths';
	import starter from '../../waystation/start.ts?worker&url';
	import world from '../../waystation/world.ts?worker&url';
	import ItemsPlace from '../../lib/components/ItemsPlace.svelte';
	import SongShelf from '../../lib/components/SongShelf.svelte';
	import Talk from '../../lib/components/Talk.svelte';
	import TalkChoices from '../../lib/components/TalkChoices.svelte';
	import { messagesFor } from '../../lib/messages.ts';
	import { pageContext } from '../../lib/page-context.ts';
	import type { Stills } from '../../lib/server/assets/waystation.ts';
	import { firstChoices, isTalking } from '../../lib/talk/first.ts';
	import { say } from '../../lib/talk/sayings.ts';
	import { isHosted, PLACES } from '../../lib/waystation/places.ts';
	import { TALK } from '../../lib/waystation/talk.ts';
	import type { PageProps } from './$types';

	/**
	 * The garden. A picture with links that is complete as it comes; the script lays the living scene over the picture.
	 * A sign opens its place on the page itself, by its address: the garden comes nearer and a resident speaks. Without a
	 * script a picture of the place comes instead. From there it goes on to the full pages, which the menu has too.
	 * It has one layout for a wide window and one for a high one. Where the signs hang is in percent of the picture, from
	 * `placeInPicture`: tests/app/waystation.test.ts compares them.
	 */
	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const to = (path: string) => `${resolve('/[locale]', { locale: data.locale })}/${path}`;
	const l = $derived(text.language);
	/** The residents say nothing of the release here. */
	const page = $derived(pageContext(data.locale, m, { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }));
	const places = $derived(PLACES.flatMap(({ id, title, path }) => (isHosted(id) ? [{ id, title, path, near: data.near[id], ...TALK[id] }] : [])));
	const srcset = (stills: Stills['wide']) => stills.map((s) => `${s.path} ${s.width}w`).join(', ');
</script>

<svelte:head>
	<title>{m.site}</title>
	<script type="module" src={starter}></script>
</svelte:head>

{#snippet picture({ wide, broad, tall, high }: Stills, isFirst: boolean)}
	{#each wide.slice(-1) as still (still.path)}
		<picture class={{ near: !isFirst }}>
			{#if high.length > 0}<source media="(max-aspect-ratio: 2/3)" srcset={srcset(high)} sizes={isFirst ? 'min(125vw, 66vh)' : 'max(100vw, 66vh)'} />{/if}
			{#if tall.length > 0}<source media="(max-aspect-ratio: 1/1)" srcset={srcset(tall)} sizes="98vh" />{/if}
			{#if broad.length > 0}<source media="(max-aspect-ratio: 19/10)" srcset={srcset(broad)} sizes="100vw" />{/if}
			<img src={still.path} srcset={srcset(wide)} sizes={isFirst ? 'min(124vw, 242vh)' : 'max(100vw, 220vh)'} width={still.width} height={still.height} alt="" fetchpriority={isFirst ? 'high' : 'auto'} loading={isFirst ? 'eager' : 'lazy'} />
		</picture>
	{/each}
{/snippet}

<h1 class="raw">{m.site}</h1>
<div class="waystation" id="island" data-waystation data-scenery={data.scenery.first} data-detail={data.scenery.detail} data-script={world}>
	<!-- Behind the picture, which fades away when the scene is there. -->
	<canvas aria-hidden="true"></canvas>
	<div class="frame" data-part="frame">
		<div class="garden" data-part="picture">
			{@render picture(data.stills, true)}
			<nav aria-label={m.waystation.places}>
				<ul>
					{#each PLACES as { id, title, line, path } (id)}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on this page, and `to` resolves the language -->
						<li class="sign {id}" data-sign={id}><a href={isHosted(id) ? `#${id}` : to(path)}><b>{title[text.language]}</b><small>{line[text.language]}</small></a></li>
					{/each}
				</ul>
			</nav>
		</div>
	</div>
	{#if data.outage}<p class="note outage">{m.outage[data.outage]}</p>{/if}
	{#each places as { id, title, path, who, hi, doors, near } (id)}
		<section {id} class="place" data-lay={id === 'items' ? to(path) : undefined} tabindex="-1" aria-labelledby="{id}-title">
			{@render picture(near, false)}
			<h2 id="{id}-title" class="raw">{title[l]}</h2>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- on this page -->
			<a class="back" href="#island" aria-label={m.waystation.back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4 12 10 18 4 20 6 14 12 20 18 18 20 12 14 6 20 4 18 10 12 4 6z" /></svg></a>
			{#if isTalking(id)}
				<!-- The first step of the page of this place. Its links bring the next ones here. -->
				<div class="talking" data-talk>
					<Talk who={who[l]} pieces={say(hi[l], l)} {page}>{#snippet children(end)}<TalkChoices label={`${who[l]}: ${m.talk.choices}`} choices={firstChoices(id, to(path), l, m)} {end} />{/snippet}</Talk>
				</div>
			{:else}
			<div class="speech">
				<div class="says hi"><b>{who[l]}</b><p>{hi[l]}</p></div>
				{#if id === 'songs'}<SongShelf locale={data.locale} {m} />{/if}
				{#if id === 'items'}<ItemsPlace list={to(path)} {m} open={doors[0]!.words[l]} />{:else}
				<ul class="asks">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- `to` resolves the language -->
					{#each doors as { path, words } (path)}<li><a class="door" href={to(path)}>{words[l]}</a></li>{/each}
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</ul>
				{/if}
			</div>
			{/if}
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
	.frame {
		position: absolute;
		inset: 0;
		overflow: hidden;
		container-type: size;
	}
	/* The garden with all its places, as large as the window allows. The still goes on around it, by the numbers of STILLS. */
	.garden {
		--across: 1.24;
		--down: 1.03;
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		width: max(min(100cqw, 195cqh), 100cqw / var(--across));
		aspect-ratio: 1.95;
	}
	canvas,
	.near img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.frame img {
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		width: calc(100% * var(--across));
		max-width: none;
		height: calc(100% * var(--down));
	}
	canvas {
		visibility: hidden;
	}
	.waystation:global([data-alive]) canvas {
		visibility: visible;
	}
	.waystation:global([data-alive]) .frame img {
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
	.near img {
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
	/* A step that was brought here takes the place of the first one. */
	.place:has(> :global([data-screen])) > .talking {
		display: none;
	}
	.place > :global([data-screen] > *) {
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
	.asks {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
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
	.back:hover {
		background: var(--chosen);
	}
	.asks .door {
		color: var(--on-dark);
		background: var(--go);
	}
	.asks .door:hover {
		color: var(--ink);
	}
	/* As large as a finger. The board in it is the same at every place. */
	.sign a {
		position: relative;
		display: grid;
		place-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		white-space: nowrap;
		text-decoration: none;
		color: var(--ink);
	}
	.sign b {
		padding: 0.15rem 0.8rem 0.2rem;
		border: 2px solid #6d4c33;
		border-radius: 0.7rem;
		background: var(--paper);
		box-shadow: 0 0.2rem 0 #6d4c33;
	}
	.sign small {
		position: absolute;
		top: 100%;
		/* On a phone in lines: the places are near its edges. */
		width: max-content;
		max-width: 44cqw;
		white-space: normal;
		text-align: center;
		word-break: auto-phrase;
		padding: 0.15rem 0.7rem 0.2rem;
		border-radius: 0.7rem;
		background: var(--paper);
		visibility: hidden;
	}
	.sign a:is(:hover, :focus-visible) small {
		visibility: visible;
	}
	.sign:is(:hover, :focus-within) {
		z-index: 1;
	}
	.sign a:is(:hover, :focus-visible) b {
		background: var(--chosen);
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
	/* What has a list stands at the left of a wide window, and the resident is free at the right: `ASIDE` in views.ts. */
	@media (min-aspect-ratio: 1001/1000) {
		#songs .speech {
			/* The name on the greeting stands out above it. */
			inset: calc(var(--place-top) + 1.2rem) auto 0 clamp(0.75rem, 2vw, 1.5rem);
			translate: none;
			display: flex;
			flex-direction: column;
			justify-content: flex-end;
			align-items: center;
			width: min(36rem, 38vw);
			/* The script knows only the room of the narrow window. */
			max-height: none !important;
			/* The line of the footer is below it. */
			padding-block-end: 4.15rem;
			pointer-events: none;
		}
		#songs .speech > :global([data-shelf]) {
			max-height: none;
		}
		/* As wide as the words, below whoever says them: `ASIDE` again. */
		:is(#furniture, #fashion, #photos) .says {
			width: fit-content;
		}
		:is(#furniture, #fashion) .speech {
			left: 38%;
			width: min(50rem, 74%);
		}
	}
	/* Where the places are in the picture. */
	.world {
		left: 39.35%;
		top: 27.57%;
	}
	.start {
		left: 72.62%;
		top: 19.09%;
	}
	.items {
		left: 22.16%;
		top: 25.72%;
	}
	.furniture {
		left: 16.78%;
		top: 43.95%;
	}
	.fashion {
		left: 22.36%;
		top: 73.56%;
	}
	.photos {
		left: 50.63%;
		top: 66.74%;
	}
	.questions {
		left: 78.16%;
		top: 69.59%;
	}
	.songs {
		left: 85.10%;
		top: 39.80%;
	}
	.records {
		left: 64.71%;
		top: 37.28%;
	}
	@media (max-aspect-ratio: 19/10) {
		.garden {
			--across: 1;
			--down: 1.9;
		}
	}
	@media (max-aspect-ratio: 1/1) {
		.garden {
			width: max(min(100cqw, 53cqh), 100cqw / var(--across));
			aspect-ratio: 0.53;
			--across: 1.85;
			--down: 1;
		}
		.world {
			left: 43.15%;
			top: 26.55%;
		}
		.start {
			left: 74.30%;
			top: 17.15%;
		}
		.items {
			left: 26.68%;
			top: 39.17%;
		}
		.furniture {
			left: 29.06%;
			top: 64.22%;
		}
		.fashion {
			left: 77.08%;
			top: 64.47%;
		}
		.photos {
			left: 21.67%;
			top: 81.56%;
		}
		.questions {
			left: 78.56%;
			top: 82.38%;
		}
		.songs {
			left: 74.70%;
			top: 38.52%;
		}
		.records {
			left: 82.09%;
			top: 53.10%;
		}
	}
	@media (max-aspect-ratio: 2/3) {
		.garden {
			--across: 1.25;
			--down: 1.2;
		}
	}
	.outage {
		position: absolute;
		inset: auto 0 1rem;
		text-align: center;
	}
	@media (max-width: 52rem) {
		/* With the mark of the test site above it, it still ends with the window of a small phone. */
		.waystation {
			min-height: 31rem;
		}
		.speech {
			bottom: 0.75rem;
			gap: 0.6rem;
		}
		.speech:has(> :global([data-shelf]:not([hidden]))) {
			max-height: calc(100svh - var(--above) - var(--place-top) - 1.1rem);
		}
		.says {
			max-height: 26svh;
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
			max-height: 27svh;
			overflow-y: auto;
			padding-block-end: 0.2rem;
		}
		.asks a {
			padding: 0.3rem 0.8rem;
			font-size: 0.88rem;
		}
		.sign b {
			padding-inline: 0.5rem;
			font-size: 0.85rem;
		}
	}
	/* The face stays free above a list. */
	@media (max-aspect-ratio: 1/1) {
		#songs .speech > :global([data-shelf]) {
			max-height: 63svh;
		}
		#songs .speech:has(:global([data-part='filled']:not([hidden]))) > .hi {
			display: none;
		}
	}
	/* The names stand side by side also in the longest language. */
	@media (max-width: 24rem) {
		.sign b {
			padding-inline: 0.4rem;
			font-size: 0.8rem;
		}
	}
	/* Chrome lays out what is folded too, to read the page for itself once it is there: most of a second on a slow device. */
	:global(details:not([open]) > :not(summary)) {
		display: none;
	}
	/* The switch of the scene, in the menu. */
	:global(.shell > header .menu button[data-scene]) {
		min-height: 2.75rem;
	}
	@media (prefers-reduced-motion: no-preference) {
		.waystation:global([data-alive]) .frame img {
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
