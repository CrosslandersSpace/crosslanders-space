<script lang="ts">
	import '../../../../../lib/book/signs.css';
	import { resolve } from '$app/paths';
	import starter from '../../../../../client/book.ts?worker&url';
	import { bookWords } from '../../../../../lib/book/words.ts';
	import Fitting from '../../../../../lib/components/book/Fitting.svelte';
	import BookHead from '../../../../../lib/components/book/BookHead.svelte';
	import Whole from '../../../../../lib/components/book/Whole.svelte';
	import SongPart from '../../../../../lib/components/SongPart.svelte';
	import { COLLECTED, isNoted, isSorted, viewsOf, type BookKind } from '../../../../../lib/contracts/book.ts';
	import { dataElement } from '../../../../../lib/json.ts';
	import { aboutField } from '../../../../../lib/gaps.ts';
	import { messagesFor } from '../../../../../lib/messages.ts';
	import { pageContext } from '../../../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { words, lang } = $derived(bookWords(data.locale));
	const kind = $derived(data.list.kind);
	const isDecor = $derived(kind === 'decor');
	const sorted = $derived(isSorted(kind));
	const inLibrary = $derived(data.list.library !== undefined);
	const title = $derived(kind === 'all' ? words.found : words.kinds[kind]);
	/** Always there above the list. On a phone they stand behind the button. */
	const ABOVE = $derived([...(kind === 'all' || kind === 'recipes' || isNoted(kind) ? [['own', kind === 'recipes' ? words.learned : words.owned]] : []), ...(kind === 'dyes' ? [['hue', words.hue]] : []), ...(sorted ? [['style', words.style]] : []), ...(isDecor ? [['place', words.where]] : [])] as [string, string][]);
	const marked = $derived([['limit', words.limit], ['tag', words.tag]]);
	const MORE = $derived([...(inLibrary ? [['grade', words.grade], ...marked] : kind === 'all' || kind === 'currencies' || kind === 'quests' ? marked : [...(sorted ? [['recipe', words.recipe]] : []), ['way', words.way], ...(sorted ? [['does', words.does]] : []), ...marked, ...(isDecor ? [['size', words.size]] : []), ['grade', words.grade], ...(sorted || kind === 'recipes' ? [['set', words.set]] : []), ['material', words.material]])] as [string, string][]);
	const views = $derived(viewsOf(kind).length > 1);
	/** The songs are heard at the foot of their list. */
	const songs = $derived(kind === 'music' ? pageContext(data.locale, messagesFor(data.locale).messages, { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } }) : null);
	/** The one thing that the page is about, if it has a number. */
	const opened = $derived(data.opened);
	const thing = $derived(opened && pageContext(data.locale, messagesFor(data.locale).messages, opened.content.texts));
	const name = $derived(opened && (thing!.nameOf({ type: 'item', id: opened.content.entity.id }) ?? `#${opened.content.entity.id}`));
	const about = $derived(opened && aboutField(opened.content.entity, thing!));
	const said = $derived(opened && about ? thing!.textOf(opened.content.entity, about)?.text : undefined);
</script>

<svelte:head>
	<title>{name ? `${name} - ` : ''}{title} - {words.title}</title>
	{#if opened}<link rel="canonical" href={opened.address} />{#if said}<meta name="description" content={said} />{/if}{/if}
	<script type="module" src={starter}></script>
</svelte:head>
<div class={['book', kind, { plain: !sorted, library: inLibrary, looking: opened, broad: opened }]} {lang} data-book data-opened={opened?.content.entity.id}>
	<div class="top">
		<BookHead locale={data.locale} {lang} {words} {title} {kind} back={resolve('/[locale]/book', { locale: data.locale })} release={data.release} outage={data.outage}>
			{#snippet count()}<span class="count" data-part="count" data-collected={COLLECTED.includes(kind as BookKind) ? '' : undefined}></span>{/snippet}
			{#snippet rest()}
				<form role="search">
					<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.500" /><path d="m15 15 6 6" /></svg>
					<input type="search" name="q" data-part="search" placeholder={words.search} aria-label={words.search} autocomplete="off" enterkeyhint="search" />
				</form>
				{#if MORE.length + ABOVE.length > 0}<button type="button" class={['dark', { phone: MORE.length === 0 }]} data-part="filter" aria-haspopup="dialog" title={words.filter}><span class="sign" data-sign="filter"></span><span class="raw">{words.filter}</span><b data-part="badge" hidden></b></button>{/if}
				{#if views}<div class="views" role="group" aria-label={words.view} data-filter="view"></div>{/if}
				{#if sorted}
					<button type="button" class="make" data-part="make" data-make aria-pressed="false"><span class="sign" data-sign={isDecor ? 'pin' : 'wardrobe'}></span>{isDecor ? words.making : words.fitting}</button>
				{/if}
			{/snippet}
		</BookHead>
		<div class="bar" data-part="bar" hidden={ABOVE.length === 0}>
			{#if ABOVE.some(([f]) => f === 'own')}<div class="group" role="group" aria-label={kind === 'recipes' ? words.learned : words.owned} data-filter="own"></div>{/if}
			{#if kind === 'dyes'}<div class="group" role="group" aria-label={words.hue} data-filter="hue"></div>{/if}
			{#if sorted}<div class="group wide" role="group" aria-label={words.style} data-filter="style"></div>{/if}
			<div class="group wide" role="group" aria-label={words.season} data-part="seasons" hidden></div>
			{#if isDecor}<div class="group" role="group" aria-label={words.where} data-filter="place"></div>{/if}
		</div>
	</div>
	<nav data-part="index" aria-label={title} hidden></nav>
	<main data-part="list" tabindex="-1" data-play={songs?.m.songs.playSong} data-pause={songs?.m.songs.pauseSong}><noscript><p>{words.noScript}</p></noscript></main>
	{#if songs}<div class="player" data-pane lang={data.locale}><SongPart slot="" page={songs} /></div>{/if}
	<aside class={['look-side', { moving: kind === 'emotes' }]} data-part="look" hidden={!opened}>
		<div class="doors">
			<button type="button" class="onward" data-part="before" aria-label={words.before} title={words.before}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.500 7.500 12l7.500 7.500" /></svg></button>
			<button type="button" class="onward" data-part="after" aria-label={words.after} title={words.after}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4.500 7.500 7.500L9 19.500" /></svg></button>
			<button type="button" class="widen" data-part="widen" aria-expanded="false" title={words.widen}><span class="sign" data-sign="more"></span><span class="raw" data-part="widen-words">{words.widen}</span></button>
			<button type="button" class="shut" data-part="close" aria-label={words.close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
		</div>
		<div class="stage" data-part="stage">{#if opened?.picture}<img class="soon" src={opened.picture.path} alt="" />{/if}</div>
		<div class="facts" data-part="facts">{#if name}<h2>{name}</h2>{/if}</div>
		<div class="all" data-part="all" tabindex="-1" aria-busy="false" hidden={!opened}>{#if opened && thing}<Whole {...opened} page={thing} />{/if}</div>
	</aside>
	{#if sorted}<aside class="board-side" data-part="boards" aria-label={isDecor ? words.board : words.outfits} hidden>{#if !isDecor}<Fitting locale={data.locale} {words} />{/if}</aside>{/if}
	<p class="status" role="status" data-part="status"></p>
	<dialog data-part="panel" aria-label={words.filter}>
		<div class="sheet">
			<button type="button" class="shut" data-close aria-label={words.close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
			<div class="choices">
				{#if views}<div class="phone"><h3>{words.view}</h3><div class="options" role="group" aria-label={words.view} data-filter="view"></div></div>{/if}
				{#if sorted}
					<div class="phone"><button type="button" class="make" data-make aria-pressed="false">{isDecor ? words.making : words.fitting}</button></div>
				{/if}
				{#each ABOVE as [filter, name] (filter)}
					<div class="phone"><h3>{name}</h3><div class="options" role="group" aria-label={name} data-filter={filter}></div></div>
				{/each}
				{#each MORE as [filter, name] (filter)}<div><h3>{name}</h3><div class="options" role="group" aria-label={name} data-filter={filter}></div></div>{/each}
			</div>
			<button type="button" class="go" data-close data-part="see">{words.close}</button>
		</div>
	</dialog>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- data of our own, and nothing in it can end the element -->
	{@html dataElement('data', data.list) + dataElement('words', words)}
</div>

<style>
	:global(:root:has(.book)) {
		scrollbar-gutter: auto;
	}
	.book {
		--tint: #8fd0c0;
		--card: #e9f3ec;
		--mine: #bfe5da;
		--wood: #a9713d;
		--cork: #dcb27c;
		--night: #26364a;
		--lit: #ffffff26;
		--star: #dd8f12;
		--own: #2f7d5f;
		--c0: #e2673f;
		--c1: #5b8fd8;
		--c2: #58a86b;
		--c3: #b07bd0;
		--c4: #d9a52f;
		--c5: #4fb0b8;
		--side: 0px;
		display: grid;
		grid-template: auto minmax(0, 1fr) / 13.5rem minmax(0, 1fr) auto auto;
		height: 100dvh;
		overflow: hidden;
		font-weight: 700;
		line-height: 1.3;
		color: var(--ink);
		background: var(--tint);
	}
	.fashion { --tint: #f6b0a2; }
	.recipes { --tint: #e8d3a4; }
	.dyes { --tint: #c9b6ee; }
	.emotes { --tint: #a9b8f2; }
	.music { --tint: #efb98a; }
	.finds { --tint: #8cc6ec; }
	.tools { --tint: #c3cbd6; }
	.materials { --tint: #b9dca0; }
	.currencies { --tint: #f7e08e; }
	.supplies { --tint: #d8c3b4; }
	.gifts { --tint: #f5bcd0; }
	.quests { --tint: #f3c878; }
	.all { --tint: #a9d9f0; }
	.top {
		display: grid;
		grid-column: 1 / -1;
		gap: 0.8rem;
		padding: 0.8rem 1rem;
	}
	.count {
		font-size: 1.2rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	form {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.6rem;
		min-width: 6rem;
		height: 3rem;
		padding: 0 1.1rem;
		border-radius: 1.5rem;
		background: var(--paper);
	}
	form:focus-within {
		outline: 3px solid var(--ink);
	}
	svg {
		flex: none;
		width: 1.25rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	form input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: 0;
		font: inherit;
		font-size: 1.05rem;
		font-weight: 400;
		color: inherit;
		background: none;
	}
	.bar {
		display: flex;
		gap: 0.8rem;
		min-width: 0;
	}
	.phone {
		display: none;
	}
	nav {
		display: flex;
		flex-direction: column;
		overflow: hidden auto;
		padding: 0 0 1rem 0.75rem;
		scrollbar-width: thin;
	}
	main {
		position: relative;
		overflow: hidden auto;
		width: auto;
		margin: 0;
		padding: 0.9rem 1rem 2rem;
		border-radius: 0;
		background: var(--paper);
		box-shadow: none;
		scrollbar-width: thin;
	}
	.book > :global(.dye-sheet) {
		position: relative;
		z-index: 2;
		grid-row: 2;
		grid-column: 2;
		overflow: hidden auto;
		padding: 0.9rem 1rem 2rem;
		background: var(--paper);
		scrollbar-width: thin;
	}
	main:focus {
		outline: 0;
	}
	.look-side {
		position: relative;
		grid-row: 2;
		grid-column: 3;
		display: grid;
		/* The name stands at the same height for every thing, however much there is to say. */
		grid-template-rows: auto minmax(0, 45fr) minmax(0, 55fr);
		gap: 0.3rem;
		width: 23rem;
		min-height: 0;
		padding: 0.6rem 1rem 0;
		border-left: 3px solid var(--tint);
		background: var(--paper);
	}
	/* Of a gesture there is much to see and little to read. */
	.look-side.moving {
		grid-template-rows: auto minmax(0, 74fr) minmax(0, 26fr);
		width: 32rem;
	}
	.board-side {
		position: relative;
		grid-row: 2;
		grid-column: 4;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		width: 30rem;
		min-height: 0;
		padding: 0.8rem 0.8rem 0.8rem 2.3rem;
		border-radius: 1.4rem 0 0;
		color: var(--on-dark);
		background: var(--night);
	}
	[hidden] {
		display: none !important;
	}
	.stage {
		position: relative;
		min-height: 0;
	}
	.facts {
		overflow: hidden auto;
		padding-bottom: 1rem;
		scrollbar-width: thin;
	}
	/* A row of its own: nothing of the thing lies under it. */
	.doors {
		display: flex;
		gap: 0.4rem;
		margin-inline: -0.4rem;
	}
	.doors .shut {
		position: static;
	}
	.look-side .shut {
		margin-left: auto;
	}
	.broad .doors {
		position: absolute;
		z-index: 5;
		top: 0.6rem;
		right: 0.6rem;
		margin: 0;
	}
	.widen,
	.onward {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-width: 2.75rem;
		height: 2.75rem;
		padding: 0 0.9rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		color: var(--ink);
		background: var(--card);
		cursor: pointer;
	}
	.onward {
		display: none;
		padding: 0;
	}
	.all {
		position: relative;
		overflow: hidden auto;
		min-height: 0;
		padding: 0 0.6rem 1rem 0;
		scrollbar-width: thin;
	}
	.all:focus {
		outline: 0;
	}
	/* The details are a view of their own: this one thing and nothing of the list. The list waits behind it, at its place. */
	.broad .onward {
		display: flex;
	}
	.broad .bar,
	.broad .top :global(:is([data-part='filter'], .views, .make, .count)) {
		display: none;
	}
	.broad .look-side,
	.broad.making .look-side {
		position: relative;
		z-index: 20;
		left: 0;
		grid-column: 1 / -1;
		grid-template: auto minmax(0, 1fr) / 25rem minmax(0, 1fr);
		column-gap: 1.6rem;
		width: auto;
		height: auto;
		padding: 1rem 1.2rem 0 1.6rem;
		border: 0;
	}
	.broad .stage {
		height: min(26rem, 46dvh);
	}
	/* Two figures need the width as well. */
	.broad .look-side.moving {
		grid-template-columns: clamp(25rem, 36vw, 32rem) minmax(0, 1fr);
	}
	.broad .moving .stage {
		height: min(48rem, 72dvh);
	}
	/* What the quick view says in short stands in the parts beside it. */
	.broad .facts :global(:is(dl, h2 + p)) {
		display: none;
	}
	.broad .facts :global(h2) {
		font-size: 1.7rem;
	}
	.broad .all {
		grid-row: 1 / -1;
		grid-column: 2;
		padding-top: 3.4rem;
	}
	.shut {
		position: absolute;
		z-index: 5;
		top: 0.6rem;
		right: 0.6rem;
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 0;
		border-radius: 50%;
		color: var(--on-dark);
		background: var(--ink);
		cursor: pointer;
	}
	.status {
		position: fixed;
		z-index: 60;
		bottom: 1.2rem;
		left: 50%;
		margin: 0;
		padding: 0.7rem 1.2rem;
		border-radius: 1rem;
		translate: -50%;
		color: var(--on-dark);
		background: var(--ink);
	}
	.status:empty {
		display: none;
	}
	dialog {
		width: min(62rem, calc(100vw - 4rem));
		max-width: none;
		max-height: calc(100dvh - 4rem);
		padding: 0;
		border: 0;
		border-radius: 1.5rem;
		color: inherit;
		background: var(--paper);
	}
	dialog::backdrop {
		background: #26364a80;
	}
	.sheet {
		display: flex;
		flex-direction: column;
		max-height: calc(100dvh - 4rem);
	}
	.choices {
		overflow: auto;
		padding: 0.6rem 1.4rem;
	}
	.choices > div {
		padding: 0.6rem 0 0.75rem;
		border-bottom: 2px solid var(--shadow);
	}
	.choices > div:last-child {
		border: 0;
	}
	h3 {
		margin: 0 0 0.4rem;
		font-size: 0.95rem;
		color: var(--quiet);
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.go {
		flex: none;
		height: 3.4rem;
		margin: 0.5rem 1rem 1rem;
		border: 0;
		border-radius: 1rem;
		font: inherit;
		font-size: 1.15rem;
		color: var(--on-dark);
		background: var(--go);
		cursor: pointer;
	}
	.dark,
	.make {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
		height: 3rem;
		padding: 0 1.1rem;
		border: 0;
		border-radius: 1.5rem;
		font: inherit;
		color: var(--on-dark);
		background: var(--ink);
		cursor: pointer;
	}
	.dark.phone {
		display: none;
	}
	.make {
		color: var(--go);
		background: var(--paper);
		box-shadow: inset 0 0 0 3px var(--go);
	}
	.music {
		grid-template-rows: auto minmax(0, 1fr) auto;
	}
	.player {
		grid-row: 3;
		grid-column: 1 / -1;
		padding: 0 1rem;
		background: var(--paper);
		box-shadow: 0 -0.2rem 0 var(--tint);
	}
	.make:global([aria-pressed='true']) {
		color: var(--on-dark);
		background: var(--go);
	}
	.dark b {
		min-width: 1.4rem;
		border-radius: 0.7rem;
		font-size: 0.85rem;
		line-height: 1.4rem;
		text-align: center;
		background: var(--go);
	}

	/* What the script makes. */
	.book :global {
		button {
			touch-action: manipulation;
		}
		button:focus-visible {
			outline: 3px solid var(--ink);
			outline-offset: 2px;
		}
		img {
			object-fit: contain;
		}
		.group,
		.views {
			display: flex;
			flex: none;
			gap: 0.1rem;
			padding: 0.2rem;
			border-radius: 0.95rem;
			background: var(--veil);
		}
		.group.wide {
			flex: 1;
			min-width: 0;
		}
		.group.wide button {
			flex: 1 1 auto;
		}
		.group button,
		.views button,
		.options button {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 0.4rem;
			height: 2.6rem;
			padding: 0 0.85rem;
			border: 0;
			border-radius: 0.8rem;
			font: inherit;
			font-size: 0.95rem;
			white-space: nowrap;
			color: inherit;
			background: none;
			cursor: pointer;
		}
		.group img,
		.options img {
			width: 2rem;
			height: 2rem;
		}
		.options button {
			height: 2.75rem;
			background: var(--card);
		}
		.group button:hover,
		.views button:hover,
		.options button:hover {
			background: var(--paper);
		}
		.options button:hover {
			background: var(--mine);
		}
		.group button[aria-pressed='true'],
		.views button[aria-pressed='true'],
		.options button[aria-pressed='true'] {
			color: var(--on-dark);
			background: var(--ink);
		}
		nav b {
			min-width: 0;
			line-height: 1.2;
			word-break: auto-phrase;
		}
		nav button {
			display: flex;
			flex: none;
			align-items: center;
			gap: 0.7rem;
			min-height: 3.4rem;
			padding: 0.2rem 0.6rem;
			border: 0;
			border-radius: 1rem 0 0 1rem;
			font: inherit;
			text-align: left;
			color: inherit;
			background: none;
			cursor: pointer;
		}
		nav img {
			flex: none;
			width: 2.8rem;
			height: 2.8rem;
		}
		nav button:hover {
			background: var(--veil);
		}
		nav button[aria-current] {
			background: var(--paper);
		}
		nav button:focus-visible {
			outline-offset: -3px;
		}
		main > section {
			content-visibility: auto;
			contain-intrinsic-size: auto var(--tall, 600px);
			/* It cuts off what sticks out of it, and the frame of a card does. */
			margin-inline: -0.5rem;
			padding-inline: 0.5rem;
		}
		h2 {
			margin: 0.6rem 0 0.6rem;
			font-size: 1.5rem;
			line-height: 1.2;
		}
		main > section:first-child h2 {
			margin-top: 0.1rem;
		}
		h2 small {
			margin-left: 0.8rem;
			font-size: 1rem;
			font-variant-numeric: tabular-nums;
		}
		main h3 {
			margin: 1rem 0 0.5rem;
			font-size: 1.05rem;
		}
		.cards,
		.ways,
		.cork {
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.cards {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(9.2rem, 1fr));
			gap: 0.6rem;
			margin-bottom: 1.2rem;
		}
		.piece,
		.way {
			position: relative;
			border-radius: 1rem;
			background: var(--card);
		}
		.have {
			background: var(--mine);
		}
		.chosen {
			outline: 4px solid var(--ink);
		}
		.pinned {
			outline: 4px solid var(--go);
		}
		.open {
			display: flex;
			border: 0;
			border-radius: inherit;
			font: inherit;
			color: inherit;
			background: none;
			cursor: pointer;
		}
		.piece .open {
			flex-direction: column;
			align-items: center;
			width: 100%;
			height: 100%;
			min-height: 8.2rem;
			padding: 0.5rem 0.4rem 0.6rem;
		}
		.piece img,
		.piece .blank {
			width: 6rem;
			height: 5.4rem;
			margin-bottom: auto;
		}
		.open b {
			word-break: auto-phrase;
			text-wrap: balance;
			font-size: 0.85rem;
			line-height: 1.25;
			text-align: center;
		}
		.open:hover img {
			scale: 1.06;
		}
		/* The circle is small, and what one can hit is not. */
		.mark {
			position: relative;
			width: 2.75rem;
			height: 2.75rem;
			border: 0;
			background: none;
			cursor: pointer;
		}
		.piece .mark {
			position: absolute;
			top: 0;
			left: 0;
		}
		.mark::before {
			content: '';
			position: absolute;
			inset: 0.45rem;
			border: 2px solid var(--control);
			border-radius: 50%;
			background: var(--paper);
		}
		.mark:hover::before {
			border-color: var(--go);
		}
		.mark[aria-pressed='true']::before {
			border-color: var(--ink);
			background: var(--ink);
		}
		.mark[aria-pressed='true']::after {
			content: '';
			position: absolute;
			top: 0.95rem;
			left: 1.17rem;
			width: 0.4rem;
			height: 0.7rem;
			border: solid var(--on-dark);
			border-width: 0 3px 3px 0;
			rotate: 45deg;
		}
		.scroll::before {
			border-radius: 0.45rem;
		}
		.count {
			font-style: normal;
		}
		.piece > .count,
		.only {
			position: absolute;
			top: 0.4rem;
			left: 0.4rem;
			padding: 0.1rem 0.5rem;
			border-radius: 0.6rem;
			font-size: 0.8rem;
			font-style: normal;
			color: var(--on-dark);
			background: var(--ink);
		}
		/* As in the library of the game: the sets of a season, and in a set a place for each grade. */
		.seasons {
			display: none;
		}
		[data-part='seasons'] button {
			gap: 0.4rem;
		}
		[data-part='seasons'] small,
		nav small {
			color: inherit;
			font-size: 0.78rem;
			font-variant-numeric: tabular-nums;
		}
		&.library nav button > span {
			display: grid;
			min-width: 0;
		}
		.sets {
			display: grid;
			/* Two, and one while the details stand beside them on a small screen: the stars would meet the circles. */
			grid-template-columns: repeat(auto-fill, minmax(max(32rem, 34%), 1fr));
			gap: 0.7rem;
			margin-bottom: 1.4rem;
		}
		.set {
			padding: 0.5rem 0.6rem 0.6rem;
			border-radius: 1.1rem;
			background: var(--card);
		}
		.set.full {
			box-shadow: inset 0 0 0 3px var(--own);
		}
		.set header {
			display: flex;
			align-items: center;
			gap: 0.6rem;
			margin: 0 0.2rem 0.4rem;
		}
		.set header small {
			font-variant-numeric: tabular-nums;
			white-space: nowrap;
		}
		.gets {
			display: flex;
			gap: 0.4rem;
			font-size: 0.86rem;
		}
		.gets > span {
			display: flex;
			align-items: center;
		}
		.gets img {
			width: 1.7rem;
			height: 1.7rem;
		}
		.families {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(24rem, 100%), 1fr));
			gap: 0.7rem;
			margin-bottom: 1.2rem;
		}
		/* The four sorts of enhancement of a tool in one row. */
		&.supplies .families {
			grid-template-columns: repeat(auto-fill, minmax(min(17.5rem, 100%), 1fr));
		}
		.blank {
			display: grid;
			place-items: center;
			font-size: 0.75rem;
			font-weight: 400;
			color: var(--quiet);
		}
		.family {
			padding: 0.4rem;
		}
		.family .places {
			grid-template-columns: repeat(var(--n), minmax(0, 1fr));
			height: 100%;
		}
		.family .place img {
			opacity: 1;
		}
		&.tools .families {
			grid-template-columns: repeat(auto-fill, minmax(min(34rem, 100%), 1fr));
		}
		.hear {
			position: absolute;
			top: 2.6rem;
			right: 0.4rem;
			display: grid;
			place-items: center;
			width: 2.9rem;
			height: 2.9rem;
			border: 0;
			border-radius: 50%;
			color: var(--on-dark);
			background: var(--go);
			cursor: pointer;
		}
		.hear::before {
			content: '';
			width: 1rem;
			height: 1.1rem;
			background: currentColor;
			clip-path: polygon(10% 0, 100% 50%, 10% 100%);
		}
		.hear[data-playing='true']::before {
			clip-path: polygon(0 0, 35% 0, 35% 100%, 65% 100%, 65% 0, 100% 0, 100% 100%, 0 100%);
		}
		.piece.title .open {
			min-height: 3.6rem;
			justify-content: center;
			padding: 0.4rem 0.6rem 0.4rem 2.8rem;
		}
		.title .mark {
			top: calc(50% - 1.375rem);
		}
		.cards:has(> .title) {
			grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
		}
		.title .stars {
			display: none;
		}
		.purses {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(40rem, 100%), 1fr));
			gap: 0.6rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.purse {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 0.75fr) minmax(0, 2fr);
			align-items: center;
			gap: 0.3rem 0.8rem;
			min-height: 4.6rem;
			padding: 0.2rem 0.8rem 0.2rem 0.4rem;
			border-radius: 1rem;
			background: var(--card);
		}
		.purse .open {
			align-items: center;
			gap: 0.6rem;
			min-width: 0;
			padding: 0;
			text-align: left;
		}
		.purse .open b {
			font-size: 0.95rem;
			text-align: left;
		}
		.purse img {
			flex: none;
			width: 4rem;
			height: 4rem;
		}
		.purse .cell {
			flex-wrap: wrap;
			font-size: 0.85rem;
		}
		.purse .cell > small {
			flex-basis: 100%;
		}
		.uses {
			display: flex;
			flex-wrap: wrap;
			gap: 0.3rem;
		}
		.use {
			display: inline-flex;
			align-items: center;
			gap: 0.3rem;
			min-height: 2.2rem;
			padding: 0 0.7rem;
			border-radius: 0.7rem;
			font-size: 0.85rem;
			text-decoration: none;
			color: inherit;
			background: var(--paper);
		}
		.facts .use {
			background: var(--card);
		}
		a.use:hover {
			background: var(--mine);
		}
		.use small {
			color: var(--quiet);
		}
		.sellers {
			display: grid;
			gap: 0.35rem;
			margin: 0;
			padding: 0.4rem 0;
			list-style: none;

			li {
				display: flex;
				flex-wrap: wrap;
				align-items: baseline;
				gap: 0 0.5rem;
			}
			b {
				font-weight: 600;
			}
		}
		.asks {
			display: grid;
			gap: 0.2rem;
		}
		.group .hue {
			position: relative;
			width: 2.6rem;
			padding: 0;
			border-radius: 50%;
		}
		.options .hue {
			position: relative;
			width: 2.75rem;
			padding: 0;
			border-radius: 50%;
			background: none;
		}
		:is(.group, .options) .hue[aria-pressed='true'] {
			background: none;
		}
		.whole {
			flex: none;
			height: 2.75rem;
			margin: -0.3rem -0.2rem -0.3rem auto;
			padding: 0 0.9rem;
			border: 0.45rem solid transparent;
			border-width: 0.45rem 0;
			border-radius: 1.4rem;
			font: inherit;
			font-size: 0.85rem;
			color: inherit;
			background: var(--paper) padding-box;
			cursor: pointer;
		}
		.whole:hover {
			background-color: var(--mine);
		}
		.whole[aria-pressed='true'] {
			color: var(--on-dark);
			background-color: var(--own);
		}
		.places {
			display: grid;
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: 0.35rem;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		.place {
			position: relative;
			border-radius: 0.8rem;
			background: var(--paper);
		}
		.place .open {
			flex-direction: column;
			align-items: center;
			width: 100%;
			height: 100%;
			padding: 1rem 0.15rem 0.3rem;
		}
		.place img,
		.place .blank {
			width: 88%;
			height: 4.6rem;
		}
		.place:not(.have) img {
			opacity: 0.75;
		}
		.place .open b {
			margin-top: auto;
			font-size: 0.75rem;
			line-height: 1.2;
		}
		.place .mark {
			position: absolute;
			top: -0.2rem;
			left: -0.2rem;
		}
		.place .stars {
			position: absolute;
			top: 0.4rem;
			right: 0.35rem;
			font-size: 0.66rem;
			line-height: 1;
			letter-spacing: -0.08em;
			pointer-events: none;
		}
		.who {
			padding: 0 0.2rem;
			font-size: 0.86rem;
			line-height: 1.2;
			text-align: center;
			word-break: auto-phrase;
			text-wrap: balance;
		}
		.grades {
			grid-column: 1 / -1;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			width: 100%;
		}
		.grades button {
			display: grid;
			justify-items: center;
			align-content: center;
			width: 100%;
			min-height: 3.4rem;
			padding: 0.2rem;
			border: 0;
			border-radius: 0.8rem;
			font: inherit;
			color: inherit;
			background: var(--card);
			cursor: pointer;
		}
		.grades img {
			width: 2.6rem;
			height: 2.3rem;
		}
		.grades .stars {
			font-size: 0.68rem;
			letter-spacing: -0.08em;
			white-space: nowrap;
		}
		.grades button[aria-pressed='true'] {
			background: var(--mine);
			box-shadow: inset 0 0 0 3px var(--own);
		}
		.stars {
			font-style: normal;
			letter-spacing: 0;
			color: var(--star);
		}
		.piece .stars {
			position: absolute;
			top: 0.8rem;
			left: 2.6rem;
			font-size: 0.72rem;
			line-height: 1;
			pointer-events: none;
			text-shadow: 0 0 2px var(--paper), 0 0 2px var(--paper);
		}
		.piece > .count ~ .stars {
			top: 0.65rem;
			left: 3.9rem;
		}
		.way .stars {
			flex: none;
			font-size: 0.75rem;
		}
		/* Beside the plus there is no room for a row. */
		&.making .piece .stars {
			top: 2.6rem;
			left: 1rem;
			writing-mode: vertical-rl;
			text-orientation: upright;
			/* Five of them end above the name. */
			font-size: 0.68rem;
			letter-spacing: -0.12em;
		}
		&.making .piece .only {
			inset-inline: auto 0.4rem;
		}
		.fact .stars {
			margin-inline-end: 0.5rem;
		}
		.limit {
			position: absolute;
			top: 0.35rem;
			right: 0.35rem;
			display: grid;
			place-items: center;
			width: 1.7rem;
			height: 1.7rem;
			border-radius: 50%;
			color: var(--on-dark);
			background: var(--link);
		}
		.limit svg {
			width: 1.2rem;
			height: 1.2rem;
			fill: none;
			stroke: currentColor;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		.limit[data-limit='spring'] {
			background: var(--spring);
		}
		.limit[data-limit='summer'] {
			background: var(--summer);
		}
		.limit[data-limit='autumn'] {
			background: var(--go);
		}
		.limit.festival {
			background: var(--festival);
		}
		.way .limit {
			position: static;
			flex: none;
		}
		.place .limit {
			top: auto;
			bottom: 0.3rem;
		}
		/* The plus has this corner. */
		&.making .piece .limit {
			top: 2.9rem;
		}
		.tags {
			display: flex;
			flex-wrap: wrap;
			gap: 0.35rem;
			margin: 0.6rem 0 0;
			padding: 0;
			list-style: none;
		}
		.tags button {
			display: flex;
			align-items: center;
			gap: 0.35rem;
			min-height: 2rem;
			padding: 0.15rem 0.75rem;
			border: 0;
			border-radius: 1rem;
			font: inherit;
			font-size: 0.85rem;
			color: inherit;
			background: var(--card);
			cursor: pointer;
		}
		.tags .limit {
			position: static;
			width: 1.4rem;
			height: 1.4rem;
			margin-inline-start: -0.45rem;
		}
		.only {
			inset: auto auto 2.3rem 0.4rem;
			padding: 0.15rem;
			color: var(--ink);
			background: var(--chosen);
		}
		.pin,
		.other {
			display: none;
		}
		&.making .pin {
			position: absolute;
			top: 0.3rem;
			right: 0.3rem;
			display: block;
			width: 2.3rem;
			height: 2.3rem;
			padding: 0;
			border: 3px solid var(--go);
			border-radius: 0.7rem;
			font: 700 1.6rem/1 sans-serif;
			color: var(--on-dark);
			background: var(--go);
			cursor: pointer;
		}
		.pins {
			display: none;
		}
		&.making .pins {
			position: absolute;
			top: 2rem;
			right: 0.1rem;
			display: block;
			min-width: 1.3rem;
			padding: 0 0.3rem;
			border-radius: 0.65rem;
			font-size: 0.8rem;
			font-style: normal;
			line-height: 1.3rem;
			text-align: center;
			color: var(--on-dark);
			background: var(--ink);
			pointer-events: none;
		}
		&.making .way .pins {
			top: calc(50% + 0.6rem);
		}
		&.making .other {
			position: absolute;
			top: 0.8rem;
			right: 2.9rem;
			display: block;
			width: 1.2rem;
			height: 1.2rem;
			border: 3px solid var(--paper);
			border-radius: 50%;
			background: var(--c1);
		}
		.ways {
			display: grid;
			gap: 0.45rem;
			margin-bottom: 1.2rem;
		}
		.way {
			display: grid;
			grid-template-columns: 3rem minmax(11rem, 1.5fr) minmax(8rem, 1fr) minmax(10rem, 1.3fr) minmax(10rem, 1.1fr) minmax(5rem, 0.8fr);
			align-items: center;
			gap: 0 0.7rem;
			min-height: 4.4rem;
			padding: 0.2rem 0.8rem 0.2rem 0.4rem;
		}
		&.unmade .way {
			grid-template-columns: 3rem minmax(11rem, 1.5fr) minmax(8rem, 1fr) minmax(10rem, 1.3fr) minmax(5rem, 1fr);
		}
		&.making .way {
			padding-right: 3.4rem;
		}
		&.making .way .pin {
			top: calc(50% - 1.15rem);
		}
		&.making .way .stars {
			position: static;
			writing-mode: vertical-rl;
			text-orientation: upright;
			font-size: 0.6rem;
			letter-spacing: -0.12em;
		}
		.way .count {
			font-size: 0.8rem;
			text-align: center;
		}
		.way .open {
			align-items: center;
			gap: 0.8rem;
			min-width: 0;
			min-height: 3.8rem;
			padding: 0;
			text-align: left;
		}
		.way .open b {
			font-size: 0.98rem;
			text-align: left;
		}
		.way .open img {
			flex: none;
			width: 4rem;
			height: 3.6rem;
		}
		.cell {
			display: flex;
			align-items: center;
			gap: 0.1rem 0.6rem;
			min-width: 0;
		}
		.cell small {
			flex: none;
			font-size: 0.75rem;
			color: var(--quiet);
		}
		.costs {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.1rem 0.7rem;
			font-variant-numeric: tabular-nums;
		}
		.cost {
			display: inline-flex;
			align-items: center;
			white-space: pre;
		}
		.cost img {
			width: 2rem;
			height: 2rem;
		}
		.else {
			font-size: 0.85rem;
		}
		.none {
			padding: 3rem 1rem;
			text-align: center;
		}
		.none button {
			display: block;
			margin: 1rem auto;
		}
		.none button,
		.wide:not(.group),
		.small {
			min-height: 2.75rem;
			padding: 0.3rem 1rem;
			border: 0;
			border-radius: 0.9rem;
			font: inherit;
			color: inherit;
			background: var(--card);
			cursor: pointer;
		}
		.facts h2 {
			margin: 0.6rem 0 0;
			font-size: 1.35rem;
		}
		.facts p {
			margin: 0.1rem 0 0.5rem;
			font-size: 0.9rem;
			color: var(--quiet);
		}
		.swatches {
			display: flex;
			flex-wrap: wrap;
			gap: 0.35rem;
			margin-bottom: 0.6rem;
		}
		.swatches button {
			width: 3rem;
			height: 3rem;
			padding: 0.1rem;
			border: 3px solid transparent;
			border-radius: 0.7rem;
			background: var(--card);
			cursor: pointer;
		}
		.swatches img {
			width: 100%;
			height: 100%;
		}
		.swatches .have {
			background: var(--mine);
		}
		.swatches [aria-current='true'] {
			border-color: var(--ink);
		}
		.buttons {
			display: flex;
			flex-wrap: wrap;
			gap: 0.45rem;
		}
		/* As wide as its words: they stay on one line, and a button without room goes below. */
		.buttons .wide {
			flex: 1 1 auto;
			padding-inline: 0.6rem;
		}
		.buttons .wide[aria-pressed='false']::before {
			content: '○ ';
		}
		.buttons .wide[aria-pressed='true'] {
			color: var(--on-dark);
			background: var(--ink);
		}
		.buttons .wide[aria-pressed='true']::before {
			content: '✓ ';
		}
		.buttons .pinning {
			flex-basis: 100%;
			color: var(--on-dark);
			background: var(--go);
		}
		.facts dl {
			margin: 0.6rem 0;
		}
		.fact {
			display: grid;
			grid-template-columns: 5.3rem 1fr;
			column-gap: 0.8rem;
			align-items: center;
			min-height: 2.2rem;
			border-top: 2px solid var(--card);
		}
		dt {
			font-size: 0.85rem;
			color: var(--quiet);
		}
		dd {
			margin: 0;
		}
		/* On a phone the colours stand below the figure, which stays in sight. */
		.fit > .dye-sheet {
			flex: none;
			padding: 0.8rem;
			border-radius: 1.2rem;
			color: var(--ink);
			background: var(--paper);
		}
		.fit:has(> .dye-sheet) {
			display: block;
			overflow: hidden auto;
		}
		.fit:has(> .dye-sheet) > :is(.outfits, .dressed, .foot) {
			display: none;
		}
		.fit:has(> .dye-sheet) > .figure-place {
			position: sticky;
			z-index: 3;
			top: 0;
			height: 17rem;
			margin-bottom: 0.5rem;
			box-shadow: 0 0.4rem 0 var(--ink);
		}
		.facts > .dye-sheet ~ * {
			display: none;
		}
		.dye-sheet header {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.4rem 0.8rem;
			margin: 0 0 0.6rem;
		}
		.dye-sheet h2 {
			flex: 1;
			margin: 0;
			white-space: nowrap;
		}
		.dye-sheet .views {
			background: var(--card);
		}
		.back-to,
		.hues button {
			min-height: 2.6rem;
			padding: 0 0.9rem;
			border: 0;
			border-radius: 0.8rem;
			font: inherit;
			font-size: 0.9rem;
			color: inherit;
			background: var(--card);
			cursor: pointer;
		}
		.back-to:hover,
		.hues button:hover {
			background: var(--mine);
		}
		.hues {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.3rem;
			margin-bottom: 0.5rem;
		}
		.hues button[aria-pressed='true'] {
			color: var(--on-dark);
			background: var(--ink);
		}
		.hues .hue {
			position: relative;
			width: 2.6rem;
			padding: 0;
			border-radius: 50%;
			background: none;
		}
		.hue::before {
			content: '';
			position: absolute;
			inset: 0.35rem;
			border: 3px solid var(--paper);
			border-radius: 50%;
			background: var(--hue);
			box-shadow: 0 0 0 1px var(--control);
		}
		.hues .hue[aria-pressed='true'] {
			background: none;
		}
		.hue[aria-pressed='true']::before {
			box-shadow: 0 0 0 4px var(--ink);
		}
		[data-hue='red'] { --hue: #c0392b; }
		[data-hue='orange'] { --hue: #e0853a; }
		[data-hue='yellow'] { --hue: #e6c445; }
		[data-hue='green'] { --hue: #6c9f4c; }
		[data-hue='teal'] { --hue: #3b9089; }
		[data-hue='blue'] { --hue: #4469b0; }
		[data-hue='purple'] { --hue: #7d5aa6; }
		[data-hue='pink'] { --hue: #dc8fab; }
		[data-hue='brown'] { --hue: #8a6242; }
		[data-hue='white'] { --hue: #f2f0ea; }
		[data-hue='grey'] { --hue: #8c8c8c; }
		[data-hue='black'] { --hue: #2b2b30; }
		.for-board {
			margin: 0 0 0.5rem;
			padding: 0.4rem 0.8rem;
			border-radius: 0.8rem;
			color: var(--ink);
			background: var(--chosen);
		}
		.dye-line {
			margin: 0 0 0.5rem;
			font-weight: 400;
		}
		.dye-cards {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(8.4rem, 1fr));
			gap: 0.6rem;
			margin: 0;
			padding: 0.25rem;
			list-style: none;
		}
		.dye-cards .piece {
			background: var(--paper);
			box-shadow: inset 0 0 0 2px var(--card);
		}
		.dye-cards canvas {
			display: block;
			width: 100%;
			aspect-ratio: 1.3;
			height: auto;
			opacity: 0;
		}
		.dye-cards canvas[data-drawn] {
			opacity: 1;
		}
		[data-way='finished'] .dye-cards .dot {
			display: none;
		}
		[data-way='dyes'] .dye-cards {
			grid-template-columns: repeat(auto-fill, minmax(3.4rem, 1fr));
			gap: 0.35rem;
		}
		[data-way='dyes'] .dye-cards :is(canvas, .mark, .pin, .pins, b) {
			display: none;
		}
		[data-way='dyes'] .dye-cards .open {
			display: grid;
			place-items: center;
			min-height: 0;
			padding: 0.3rem;
		}
		.dye-cards .dot {
			width: 2.7rem;
			height: 2.7rem;
			background: linear-gradient(45deg, transparent 47%, var(--go) 47% 53%, transparent 53%), var(--paper);
			box-shadow: inset 0 0 0 1px var(--control);
		}
		.used {
			min-height: 2.2rem;
			padding: 0 0.6rem;
			border: 0;
			border-radius: 0.7rem;
			font: inherit;
			font-size: 0.8rem;
			color: inherit;
			background: var(--card);
			cursor: pointer;
		}
		.used::before {
			content: '○ ';
		}
		.used[aria-pressed='true']::before {
			content: '✓ ';
		}
		.thing small {
			display: block;
			overflow: hidden;
			font-size: 0.7rem;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.soon {
			position: absolute;
			inset: 0;
			width: 100%;
			height: calc(100% - var(--foot, 0rem));
		}
		/* The pose and the skin in one line: the thing needs the height. */
		.stage fieldset[data-part='person'] {
			margin: 0;
			padding: 0;
			border: 0;
		}
		&.dyes .stage fieldset[data-part='person'],
		.stage fieldset[data-part='person'] legend {
			display: none;
		}
		.stage fieldset[data-part='person'] [data-part='figure'] {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 0.2rem 0.6rem;
			font-size: 0.85rem;
		}
		.stage .look {
			position: absolute;
			inset: 0;
			height: 100%;
		}
		/* The rarer choices open over what is said below: one sees on the thing what one chooses. */
		.stage:not([data-dyeing] *) .look:has(.rest[open]) {
			overflow: visible;
		}
		.stage:not([data-dyeing] *) .rest .more {
			inset: 100% 0 auto;
		}

		.board-side button:focus-visible,
		.board-side input:focus-visible {
			outline-color: var(--on-dark);
		}
		.fold {
			position: absolute;
			top: calc(50% - 3rem);
			left: 0;
			width: 1.75rem;
			height: 6rem;
			padding: 0;
			border: 0;
			border-radius: 0 1rem 1rem 0;
			font: 700 1.6rem/1 sans-serif;
			color: var(--on-dark);
			background: var(--go);
			cursor: pointer;
		}
		.boards {
			flex: 1;
			overflow: auto;
			min-height: 0;
			scrollbar-width: thin;
		}
		.board {
			padding: 0 0 1rem;
		}
		.board header {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		[data-colour='0'] { --c: var(--c0); }
		[data-colour='1'] { --c: var(--c1); }
		[data-colour='2'] { --c: var(--c2); }
		[data-colour='3'] { --c: var(--c3); }
		[data-colour='4'] { --c: var(--c4); }
		[data-colour='5'] { --c: var(--c5); }
		.dot {
			flex: none;
			width: 1rem;
			height: 1rem;
			border-radius: 50%;
			background: var(--c);
		}
		.board header input {
			flex: 1;
			min-width: 0;
			height: 2.5rem;
			padding: 0 0.5rem;
			border: 0;
			border-radius: 0.6rem;
			font: inherit;
			font-size: 1.1rem;
			color: inherit;
			background: none;
		}
		.board header input:hover,
		.board header input:focus {
			background: var(--lit);
		}
		.board em {
			flex: none;
			padding: 0.35rem 0.8rem;
			border-radius: 0.7rem;
			font-size: 0.85rem;
			font-style: normal;
			color: var(--ink);
			background: var(--c);
		}
		:is(.worn, .cork) i .sign {
			width: 0.95rem;
			height: 0.95rem;
		}
		.small:has(> .sign) {
			display: inline-grid;
			place-items: center;
			min-width: 2.75rem;
			padding: 0.3rem;
		}
		.says + .says {
			margin-inline-start: 0.5rem;
		}
		.board-side .small {
			min-height: 2.5rem;
			font-size: 0.85rem;
			background: var(--lit);
		}
		.counted {
			margin: 0 0 0.35rem 1.5rem;
			font-size: 0.85rem;
		}
		.cork {
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 0.6rem;
			padding: 0.7rem;
			border: 6px solid var(--wood);
			border-radius: 0.9rem;
			color: var(--ink);
			background: var(--cork);
		}
		.here .cork {
			box-shadow: 0 0 0 3px var(--c);
		}
		.cork.empty {
			display: block;
			padding: 2rem 0.7rem;
			text-align: center;
		}
		.cork li {
			position: relative;
			padding: 0.3rem 0.2rem 0.2rem;
			text-align: center;
			background: var(--paper);
			box-shadow: 0 0.2rem 0.4rem var(--shadow);
		}
		.cork li::before {
			content: '';
			position: absolute;
			z-index: 1;
			top: -0.35rem;
			left: calc(50% - 0.4rem);
			width: 0.8rem;
			height: 0.8rem;
			border-radius: 50%;
			background: var(--c);
		}
		.cork .lacks {
			background: var(--button);
		}
		.thing {
			width: 100%;
			padding: 0;
			border: 0;
			background: none;
			cursor: pointer;
		}
		.thing img {
			display: block;
			width: 100%;
			height: 4.6rem;
		}
		.cork li > i {
			position: absolute;
			top: 3.4rem;
			right: 0.2rem;
			display: grid;
			place-items: center;
			width: 1.4rem;
			height: 1.4rem;
			border-radius: 50%;
			color: var(--on-dark);
			background: var(--ink);
			pointer-events: none;
		}
		.steps {
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
		.step {
			width: 2rem;
			height: 2rem;
			padding: 0;
			border: 0;
			border-radius: 0.5rem;
			font: 700 1.2rem/1 sans-serif;
			color: var(--go);
			background: none;
			cursor: pointer;
		}
		.step:hover {
			background: var(--shadow);
		}
		.foot {
			display: flex;
			flex-wrap: wrap;
			align-items: start;
			gap: 0.4rem;
			margin-top: 0.4rem;
		}
		.foot > :last-child {
			margin: 0 0 0 auto;
		}
		.needs {
			flex: 1;
			border-radius: 0.8rem;
			color: var(--ink);
			background: var(--paper);
		}
		.needs[open] {
			flex-basis: 100%;
		}
		.needs summary {
			display: flex;
			align-items: center;
			gap: 0.4rem;
			width: max-content;
			min-width: 2.75rem;
			min-height: 2.5rem;
			padding: 0 0.7rem;
			list-style: none;
			cursor: pointer;
		}
		.needs summary[data-n]::after {
			content: attr(data-n);
		}
		.needs dl,
		.needs p {
			margin: 0;
			padding: 0 0.9rem 0.6rem;
			font-size: 0.9rem;
		}
		.needs dd {
			display: flex;
			flex-wrap: wrap;
			gap: 0 0.8rem;
		}
		.new {
			flex: none;
			height: 2.9rem;
			border: 2px dashed currentColor;
			border-radius: 0.9rem;
			font: inherit;
			color: inherit;
			background: none;
			cursor: pointer;
		}
		.question {
			display: grid;
			gap: 0.6rem;
			padding: 1rem 0.5rem;
		}
		.question .wide {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 0.6rem;
			min-height: 3.4rem;
			color: var(--ink);
			background: var(--paper);
		}
		.tabs {
			display: grid;
			gap: 0.6rem;
			overflow: auto;
			padding: 0.2rem;
		}
		.tab {
			display: grid;
			justify-items: center;
			gap: 0.2rem;
			width: 4.2rem;
			padding: 0.5rem 0.2rem;
			border: 3px solid transparent;
			border-radius: 0.9rem;
			font: inherit;
			font-size: 0.8rem;
			color: inherit;
			background: var(--lit);
			cursor: pointer;
		}
		.tab[aria-pressed='true'] {
			border-color: var(--c);
		}
		.tab img {
			width: 3rem;
			height: 2.8rem;
			border-radius: 0.5rem;
			background: var(--paper);
		}
		.tab b {
			min-width: 1.5rem;
			padding: 0 0.35rem;
			border-radius: 0.75rem;
			line-height: 1.5rem;
			color: var(--ink);
			background: var(--paper);
		}
		.tab.more {
			font-size: 1.5rem;
		}

		/* The fitting room. */
		.outfits {
			display: flex;
			flex: none;
			flex-wrap: wrap;
			gap: 0.4rem;
		}
		.outfits button {
			min-width: 2.75rem;
			max-width: 12rem;
			min-height: 2.5rem;
			padding: 0 0.8rem;
			overflow: hidden;
			border: 0;
			border-radius: 0.8rem;
			font: inherit;
			text-overflow: ellipsis;
			white-space: nowrap;
			color: inherit;
			background: var(--lit);
			cursor: pointer;
		}
		.outfits button[aria-pressed='true'] {
			color: var(--ink);
			background: var(--paper);
		}
		.figure-choices button {
			min-height: 2.5rem;
			padding: 0 0.8rem;
			border: 0;
			border-radius: 0.8rem;
			font: inherit;
			font-size: 0.9rem;
			color: var(--ink);
			background: var(--veil);
			box-shadow: inset 0 0 0 1px var(--ink);
			cursor: pointer;
		}
		.figure-choices .tone {
			width: 2.5rem;
			padding: 0;
			border: 3px solid var(--paper);
			border-radius: 50%;
			background: var(--tone);
		}
		.figure-choices button[aria-pressed='true'] {
			box-shadow: 0 0 0 3px var(--ink);
		}
		/* All that is worn is in one line beside the figure, however much it is. */
		.worn {
			display: flex;
			flex-direction: column;
			gap: 0.4rem;
			width: 3.4rem;
			height: 100%;
			margin: 0;
			padding: 0.2rem 0;
			list-style: none;
		}
		.worn li {
			flex: 0 1 3.4rem;
			min-height: 0;
		}
		.worn .none {
			flex: 1;
			padding: 0.5rem;
			writing-mode: vertical-rl;
		}
		.worn button {
			position: relative;
			width: 100%;
			height: 100%;
			padding: 0.2rem;
			border: 0;
			border-radius: 0.8rem;
			background: var(--paper);
			cursor: pointer;
		}
		.worn button[aria-pressed='true'] {
			box-shadow: 0 0 0 3px var(--star);
		}
		.worn img {
			width: 100%;
			height: 100%;
		}
		.worn i {
			position: absolute;
			right: -0.2rem;
			bottom: -0.2rem;
			display: grid;
			place-items: center;
			width: 1.3rem;
			height: 1.3rem;
			border-radius: 50%;
			color: var(--on-dark);
			background: var(--go);
		}
		.worn .has {
			background: var(--own);
		}
		.chosen-one {
			position: absolute;
			z-index: 4;
			right: calc(100% + 0.3rem);
			display: grid;
			gap: 0.5rem;
			width: max-content;
			max-width: 12rem;
			max-height: 100%;
			overflow: auto;
			padding: 0.6rem 0.7rem;
			border-radius: 1rem;
			color: var(--ink);
			background: var(--paper);
			box-shadow: 0 0.2rem 0.9rem var(--shadow), 0 0 0 2px var(--star);
		}
		.chosen-one p,
		.chosen-one .swatches {
			margin: 0;
		}
		.chosen-one .line {
			display: flex;
			gap: 0.4rem;
		}
		.board-side .chosen-one .small {
			background: var(--card);
		}
		.chosen-one small {
			display: block;
			color: inherit;
			opacity: 0.85;
		}
		.fit .foot {
			flex-wrap: nowrap;
			align-items: center;
			margin: 0;
		}
		/* What it lists opens over the figure, which keeps its size. */
		.fit .needs {
			position: relative;
			flex: none;
			order: 1;
		}
		.fit .needs > div {
			position: absolute;
			z-index: 5;
			right: 0;
			bottom: calc(100% + 0.4rem);
			width: min(24rem, 80vw);
			max-height: 55dvh;
			overflow: auto;
			padding-top: 0.7rem;
			border-radius: 1rem;
			color: var(--ink);
			background: var(--paper);
			box-shadow: 0 0.2rem 0.9rem var(--shadow);
		}
		.fit .foot .line {
			display: flex;
			flex: 1;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.4rem;
			margin: 0;
		}
		.fit .foot .line input {
			flex: 1;
			min-width: 6rem;
			height: 2.5rem;
			padding: 0 0.6rem;
			border: 0;
			border-radius: 0.6rem;
			font: inherit;
			color: inherit;
			background: var(--lit);
		}
		.saved {
			opacity: 0.85;
			color: inherit;
		}
		.everywhere {
			min-height: 2.5rem;
			margin-left: 1rem;
			padding: 0 1rem;
			border: 0;
			border-radius: 1.25rem;
			font: inherit;
			color: var(--on-dark);
			background: var(--ink);
			cursor: pointer;
		}
		.dye-sheet[data-worn] :is(.pin, .pins),
		&.fashion .pins {
			display: none !important;
		}
		&.fashion .pinned .pin {
			color: var(--go);
			background: var(--paper);
			box-shadow: inset 0 0 0 3px var(--go);
		}
	}
	.folded .board-side {
		width: auto;
		padding-right: 0.5rem;
	}
	/* The figure is what one wants to see. */
	.fashion:global(:not(.folded)) .board-side {
		width: 34rem;
	}
	/* There one goes back to the figure, not to the quick view. */
	.fashion.making .widen {
		display: none;
	}
	.plain .bar .group {
		margin-right: auto;
	}
	.book:global(.alone) {
		grid-template-columns: 0 minmax(0, 1fr) auto auto;
	}
	main {
		grid-row: 2;
		grid-column: 2;
	}
	nav {
		grid-row: 2;
		grid-column: 1;
	}
	@media (max-width: 100rem) and (min-width: 45.01rem) {
		.top {
			gap: 0.5rem;
			padding: 0.5rem 0.8rem;
		}
		.book {
			grid-template-columns: 12.3rem minmax(0, 1fr) auto auto;
			font-size: 0.9rem;
		}
		.look-side {
			width: 21rem;
		}
		.board-side {
			width: 24rem;
		}
		.fashion:global(:not(.folded)) .board-side {
			width: 27rem;
		}
		.book :global {
			nav button {
				min-height: 2.7rem;
			}
			nav img {
				width: 2.3rem;
				height: 2.3rem;
			}
			.group button {
				height: 2.3rem;
				padding: 0 0.6rem;
				font-size: 0.85rem;
			}
			.group img {
				width: 1.7rem;
				height: 1.7rem;
			}
			.cards {
				grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
			}
		}
	}
	@media (max-width: 45rem) {
		.book,
		.book:global(.alone) {
			grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr);
			gap: 0;
		}
		.player {
			grid-row: 4;
			padding: 0 0.65rem;
		}
		.top {
			padding: 0.5rem 0.65rem;
		}
		.bar,
		.book .top .views,
		.top .make {
			display: none;
		}
		.phone {
			display: block;
		}
		.dark.phone {
			display: flex;
		}
		.count {
			font-size: 0.95rem;
		}
		form,
		.dark {
			height: 2.75rem;
			padding: 0 0.9rem;
		}
		form {
			flex: 1 1 10rem;
		}
		nav {
			grid-row: 2;
			flex-direction: row;
			gap: 0.2rem;
			overflow: auto hidden;
			padding: 0 0.65rem;
			scrollbar-width: none;
		}
		main {
			grid-row: 3;
			grid-column: 1;
			padding: 0.6rem 0.65rem 1.5rem;
		}
		.look-side {
			position: fixed;
			z-index: 40;
			inset: auto 0 0;
			width: auto;
			height: 88dvh;
			border: 0;
			border-radius: 1.4rem 1.4rem 0 0;
			box-shadow: 0 0 0 100vh var(--shadow);
		}
		.look-side.moving {
			width: auto;
		}
		/* One long sheet, with the buttons always at hand. */
		.broad .look-side,
		.broad.making .look-side {
			position: fixed;
			z-index: 40;
			display: block;
			overflow: hidden auto;
			height: 100dvh;
			padding: 3.8rem 0.9rem 1.5rem;
			border-radius: 0;
		}
		.broad .doors {
			position: fixed;
		}
		.broad .stage {
			height: 17rem;
		}
		.broad .moving .stage {
			height: min(24rem, 50dvh);
		}
		.broad .all {
			overflow: visible;
			padding: 0.6rem 0 0;
		}
		.board-side {
			position: fixed;
			z-index: 30;
			inset: 3.5rem 0 0;
			width: auto !important;
			padding: 3rem 0.65rem 0.65rem;
			border-radius: 1.4rem 1.4rem 0 0;
		}
		.folded .board-side {
			position: relative;
			inset: auto;
			grid-row: 4;
			grid-column: 1;
			padding: 0.4rem 3.4rem 0.4rem 0.6rem;
			border-radius: 1.1rem 1.1rem 0 0;
		}
		dialog {
			width: 100%;
			max-height: none;
			height: calc(100dvh - 3.5rem);
			margin: auto 0 0;
			border-radius: 1.4rem 1.4rem 0 0;
		}
		.sheet {
			height: 100%;
			max-height: none;
		}
		.choices {
			flex: 1;
			padding: 0.4rem 0.9rem;
		}
		.book :global {
			nav button {
				min-height: 2.75rem;
				padding: 0 0.75rem;
				border-radius: 0.9rem 0.9rem 0 0;
				font-size: 0.9rem;
				white-space: nowrap;
			}
			nav img {
				display: none;
			}
			h2 {
				font-size: 1.2rem;
			}
			.cards {
				grid-template-columns: repeat(3, minmax(0, 1fr));
				gap: 0.4rem;
			}
			.piece .open {
				min-height: 8rem;
				padding: 0.5rem 0.2rem;
			}
			.piece img,
			.piece .blank {
				width: 90%;
				height: 5rem;
			}
			.piece .open b {
				font-size: 0.75rem;
			}
			.piece .stars {
				top: 2.6rem;
				left: 0.9rem;
				writing-mode: vertical-rl;
				text-orientation: upright;
				/* Five of them end above the name. */
				font-size: 0.68rem;
				letter-spacing: -0.12em;
			}
			.piece > .count ~ .stars {
				top: 1.9rem;
				left: 0.7rem;
			}
			.seasons {
				position: sticky;
				z-index: 3;
				top: -0.6rem;
				display: flex;
				gap: 0.3rem;
				overflow: auto hidden;
				margin: -0.6rem -0.65rem 0.5rem;
				padding: 0.5rem 0.65rem;
				background: var(--paper);
				scrollbar-width: none;
			}
			.seasons button {
				flex: none;
				height: 2.75rem;
				padding: 0 0.8rem;
				border: 0;
				border-radius: 1.4rem;
				font: inherit;
				font-size: 0.9rem;
				color: inherit;
				background: var(--card);
			}
			.seasons small {
				color: inherit;
				margin-left: 0.3rem;
				font-size: 0.75rem;
			}
			.seasons button[aria-pressed='true'] {
				color: var(--on-dark);
				background: var(--ink);
			}
			&.library nav button > span {
				display: flex;
				gap: 0.4rem;
				align-items: baseline;
			}
			.sets,
			.families,
			&.supplies .families,
			&.tools .families {
				grid-template-columns: minmax(0, 1fr);
			}
			.hear {
				top: 2.4rem;
				right: 0.1rem;
			}
			.cards:has(> .title) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
			.purse {
				grid-template-columns: minmax(0, 1fr);
				gap: 0.2rem;
				padding: 0.4rem 0.6rem;
			}
			.purse img {
				width: 3rem;
				height: 3rem;
			}
			.purse .cell {
				grid-column: 1;
			}
			.places {
				gap: 0.25rem;
			}
			.places.each {
				grid-template-columns: repeat(3, minmax(0, 1fr));
			}
			.place img,
			.place .blank {
				height: 3.4rem;
			}
			.places:not(.each) .stars {
				top: auto;
				right: 0;
				bottom: 0.15rem;
				left: 0;
				font-size: 0.6rem;
				text-align: center;
			}
			.places:not(.each) .place .open {
				padding-bottom: 0.9rem;
			}
			.grades {
				grid-template-columns: repeat(4, minmax(0, 1fr));
			}
			.hues {
				gap: 0.1rem;
			}
			.hues .hue {
				width: 2.35rem;
			}
			.dye-cards {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
			.dye-cards .piece .open b {
				font-size: 0.8rem;
			}
			&.making .pin {
				width: 2.6rem;
				height: 2.6rem;
			}
			&.making .pins {
				top: 2.4rem;
			}
			&.making .other {
				top: 4rem;
				right: 0.5rem;
			}
			.way,
			&.unmade .way {
				grid-template-columns: 2.75rem minmax(0, 1fr);
				gap: 0;
				padding: 0.2rem 0.6rem 0.4rem 0.1rem;
			}
			.way .open {
				min-height: 3rem;
			}
			.way .open img {
				width: 3rem;
				height: 3rem;
			}
			.cell {
				grid-column: 2;
			}
			.cell small {
				width: 3rem;
			}
			.cost img {
				width: 1.6rem;
				height: 1.6rem;
			}
			.fold {
				top: 0.4rem;
				right: 0.6rem;
				left: auto;
				width: 2.75rem;
				height: 2.75rem;
				border-radius: 0.9rem;
				rotate: 90deg;
			}
			.tabs {
				display: flex;
				align-items: center;
				min-height: 3.2rem;
			}
			.tab {
				display: flex;
				flex: none;
				align-items: center;
				width: auto;
				height: 2.8rem;
				padding: 0 0.6rem;
			}
			.tab img {
				width: 2rem;
				height: 2rem;
			}
		}
	}
</style>
