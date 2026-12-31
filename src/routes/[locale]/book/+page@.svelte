<script lang="ts">
	import { resolve } from '$app/paths';
	import starter from '../../../client/book-first.ts?worker&url';
	import { bookWords } from '../../../lib/book/words.ts';
	import BookHead from '../../../lib/components/book/BookHead.svelte';
	import { BOOK_KINDS, COLLECTED } from '../../../lib/contracts/book.ts';
	import { dataElement } from '../../../lib/json.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { words, lang } = $derived(bookWords(data.locale));
	const number = $derived(new Intl.NumberFormat(data.locale));
</script>

<svelte:head>
	<title>{words.title}</title>
	<script type="module" src={starter}></script>
</svelte:head>
<div class="book" {lang} data-book-first>
	<BookHead locale={data.locale} {lang} {words} title={words.title} back={resolve('/[locale]', { locale: data.locale })} release={data.release} outage={data.outage}>
		{#snippet rest()}
			<form role="search" action={resolve('/[locale]/book/[kind]/[[id]]', { locale: data.locale, kind: 'all' })}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.500" /><path d="m15 15 6 6" /></svg>
				<input type="search" name="q" required placeholder={words.search} aria-label={words.search} autocomplete="off" enterkeyhint="search" />
			</form>
		{/snippet}
	</BookHead>
	<main>
		{#each BOOK_KINDS as kind (kind)}
			<a class={kind} href={resolve('/[locale]/book/[kind]/[[id]]', { locale: data.locale, kind })}>
				<!-- The places of the pictures are numbers of the data, and a style in the page is not allowed. -->
				<svg class="pictures" aria-hidden="true">
					{#each data.tiles[kind] ?? [] as { file, high, left, low }, i (i)}
						<image href="/assets/book/{file}" x="{left}%" y="{100 - low - high}%" width="100%" height="{high}%" preserveAspectRatio="xMinYMax meet" />
					{/each}
				</svg>
				<b>{words.kinds[kind]}</b>
				{#if COLLECTED.includes(kind)}<span data-count={kind}>{number.format(0)} / {number.format(data.counted[kind]!.length)}</span>{/if}
			</a>
		{/each}
	</main>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- numbers of our own, and nothing in them can end the element -->
	{@html dataElement('counted', data.counted)}
</div>

<style>
	:global(:root:has(.book)) {
		scrollbar-gutter: auto;
	}
	.book {
		--decor: #8fd0c0;
		--fashion: #f6b0a2;
		--recipes: #e8d3a4;
		--dyes: #c9b6ee;
		--emotes: #a9b8f2;
		--music: #efb98a;
		--finds: #8cc6ec;
		--tools: #c3cbd6;
		--materials: #b9dca0;
		--currencies: #f7e08e;
		--supplies: #d8c3b4;
		--gifts: #f5bcd0;
		--quests: #f3c878;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 0.75rem;
		height: 100dvh;
		padding: 0.75rem 1rem 1rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--paper);
	}
	form {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
		height: 3.25rem;
		padding: 0 1.2rem;
		border: 2px solid var(--ink);
		border-radius: 1.625rem;
		background: var(--on-dark);
	}
	form:focus-within {
		outline: 3px solid var(--go);
		outline-offset: 2px;
	}
	form svg {
		flex: none;
		width: 1.3rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: 0;
		font: inherit;
		font-size: 1.1rem;
		font-weight: 400;
		color: inherit;
		background: none;
	}
	main {
		display: grid;
		gap: 0.75rem;
		width: auto;
		margin: 0;
		padding: 0;
		border-radius: 0;
		background: none;
		box-shadow: none;
		min-height: 0;
		grid-template: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.86fr) / repeat(28, minmax(0, 1fr));
		grid-template-areas:
			'a a a a a a a a b b b b b b b b g g g g g g g g h h h h'
			'a a a a a a a a b b b b b b b b i i i i j j j j k k k k'
			'c c c c d d d d e e e e f f f f l l l l l l m m m m m m';
	}
	main a {
		position: relative;
		overflow: hidden;
		padding: 0.9rem 1.1rem;
		border-radius: 1.4rem;
		line-height: 1.25;
		color: inherit;
		text-decoration: none;
		transition: scale 0.15s;
	}
	main a:hover {
		scale: 1.012;
	}
	main a:focus-visible {
		outline: 4px solid var(--ink);
		outline-offset: 2px;
	}
	.pictures {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	b,
	span {
		position: relative;
		display: block;
	}
	b {
		font-size: 1.45rem;
	}
	span {
		font-size: 1.1rem;
		font-variant-numeric: tabular-nums;
	}
	.decor { grid-area: a; background: var(--decor); }
	.fashion { grid-area: b; background: var(--fashion); }
	.recipes { grid-area: c; background: var(--recipes); }
	.dyes { grid-area: d; background: var(--dyes); }
	.emotes { grid-area: e; background: var(--emotes); }
	.music { grid-area: f; background: var(--music); }
	.finds { grid-area: g; background: var(--finds); }
	.tools { grid-area: h; background: var(--tools); }
	.materials { grid-area: i; background: var(--materials); }
	.currencies { grid-area: j; background: var(--currencies); }
	.supplies { grid-area: k; background: var(--supplies); }
	.gifts { grid-area: l; background: var(--gifts); }
	.quests { grid-area: m; background: var(--quests); }
	.decor b,
	.fashion b {
		font-size: 2.1rem;
	}
	@media (max-width: 100rem) and (min-width: 45.01rem) {
		b {
			font-size: 1.15rem;
		}
		span {
			font-size: 0.95rem;
		}
		.decor b,
		.fashion b {
			font-size: 1.6rem;
		}
	}
	@media (max-width: 45rem) {
		.book {
			display: block;
			height: auto;
			min-height: 100dvh;
			padding: 0.5rem 0.65rem 0.8rem;
		}
		form {
			flex: 0 0 100%;
			height: 2.9rem;
		}
		main {
			gap: 0.45rem;
			margin-top: 0.55rem;
			grid-template: none / repeat(6, minmax(0, 1fr));
			grid-auto-rows: 3.9rem;
			grid-template-areas:
				'a a a a a a' 'a a a a a a' 'a a a a a a'
				'c c c d d d' 'c c c d d d'
				'b b b b b b' 'b b b b b b' 'b b b b b b'
				'e e e f f f' 'e e e f f f'
				'g g g g h h' 'g g g g h h'
				'i i j j k k' 'i i j j k k'
				'l l l m m m' 'l l l m m m';
		}
		main a {
			padding: 0.55rem 0.7rem;
			border-radius: 1.1rem;
		}
		b {
			font-size: 1rem;
		}
		span {
			font-size: 0.85rem;
		}
		.decor b,
		.fashion b {
			font-size: 1.35rem;
		}
		/* A low tile has no room above the others. */
		.decor image:nth-child(5),
		.fashion image:nth-child(n + 3) {
			display: none;
		}
		.fashion image:first-child {
			x: 38%;
			y: 4%;
			height: 98%;
		}
		.fashion image:nth-child(2) {
			x: 68%;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		main a {
			transition: none;
		}
		main a:hover {
			scale: none;
		}
	}
</style>
