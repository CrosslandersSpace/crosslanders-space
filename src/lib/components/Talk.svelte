<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Locale } from '../contracts/locales.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import type { Portrait } from '../server/editorial/stories.ts';
	import type { Choice } from '../talk/choices.ts';
	import type { Piece } from '../talk/sayings.ts';
	import AboutPage from './AboutPage.svelte';
	import ArticleBlock from './ArticleBlock.svelte';
	import Mention from './Mention.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * What a resident says, whole, in a bubble; what one can ask stands beside the resident, and on a phone below the bubble.
	 * What does not fit moves in itself, and the script marks that more follows. Lies in a GameScreen. `heading`: what it is
	 * about. `face`: of whom it is about. `links`: where the thing itself is, only if such a page or list exists.
	 * `children`: the choices. `doubts`: for the fold, and `about` what else belongs there. `below`: more than a few choices.
	 * `lines`: a script shows line by line here, with buttons to go on.
	 */
	let {
		who,
		whoIn,
		pieces,
		heading = null,
		face = null,
		links = [],
		doubts = [],
		lines = false,
		page,
		about,
		below,
		children
	}: { who: string; /** The language of that name, if it is a word of the game. */ whoIn?: Locale | undefined; pieces: Piece[]; heading?: { words: string; lang?: Locale | undefined } | null; face?: Portrait | null; links?: Choice[]; doubts?: string[]; lines?: boolean; page: PageContext; about?: Snippet; below?: Snippet; children?: Snippet } = $props();
	const m = $derived(page.m.talk);
	const pictureOf = pictures();
	const quoted = (piece: Piece | undefined) => piece !== undefined && !piece.block && piece.quote === true;
	const putAll = () => [page.m.talk.own, ...doubts, ...(pieces.some((p) => !p.block && !p.hint && p.sure === false) ? [page.m.articles.unconfirmed] : []), ...pieces.flatMap((piece) => (piece.hint ? [...(piece.hint.complete ? [] : [piece.filled ? page.m.systems.template : page.m.incompleteHint]), ...(piece.hint.parts.some((p) => 'text' in p && p.inferred) ? [page.m.inferredHint] : [])] : []))].forEach((words) => putAside(words, []));
	putAll();
</script>

<div class={['talk', { full: below }]}>
	<div class="bubble">
		<p class="who" lang={whoIn}>{who}</p>
		<div class="says" data-says data-moves>
			{#if face}<img src={face.path} width={face.width} height={face.height} alt="" />{/if}
			{#if heading}<h2 lang={heading.lang}>{heading.words}</h2>{/if}
			<div class="words">
				{#each pieces as piece, i (i)}
					<svelte:element this={quoted(piece) ? 'blockquote' : 'div'} class="piece">
						{#if piece.title}<h2 lang={piece.lang}>{piece.title}</h2>{/if}
						{#if piece.block}<ArticleBlock block={piece.block} lang={piece.lang} {page} />
						{:else}
							{#if piece.quote && !quoted(pieces[i - 1])}<small>{m.quote}</small>{/if}
							{#if piece.hint}<p>{#each piece.hint.parts as part, j (j)}{#if 'text' in part}<span class={{ inferred: part.inferred }} lang={part.fallback ?? page.locale}>{part.text}</span>{:else}<span class="unknown">[{piece.filled ? page.m.systems.gap : page.m.gap[part.gap]}]</span>{/if}{/each}</p>
							{:else}<p>{#each piece.parts as part, j (j)}{#if typeof part === 'string'}<span lang={piece.lang}>{part}</span>{:else if part.target.state === 'resolved' && part.target.ref.type === 'item'}<Mention inline target={part.target} picture={pictureOf(part.target)} {page} />{:else}<TargetLink target={part.target} {page} />{/if}{/each}{#if piece.sure === false}<i class="maybe">{m.maybe}</i>{/if}</p>{/if}
						{/if}
					</svelte:element>
				{/each}
			</div>
		</div>
		{#if links.length > 0}
			<ul class="ways">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
				{#each links as { href, words, lang, small } (href)}<li><a {href} {lang}>{words}{#if small}<small>{small}</small>{/if}</a></li>{/each}
			</ul>
		{/if}
		{#if lines}
			<!-- The script shows it while it goes from line to line. -->
			<div class="turn" data-turn hidden>
				<button type="button" class="before" data-turn-by="-1" aria-label={m.before}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg></button>
				<button type="button" data-turn-by="1">{m.next}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
			</div>
		{/if}
	</div>
	<div class="side">
		{#if below}<div class="below" data-moves>{@render below()}</div>{/if}
		<div class="asks">{@render children?.()}</div>
		<AboutPage mark {page}>{@render about?.()}</AboutPage>
		<i data-whole hidden></i>
	</div>
</div>

<style>
	/* On a wide window the bubble lies below who speaks, as far as the face, and the questions stand to the right. */
	.talk {
		--side: clamp(18rem, 30%, 24rem);
		position: absolute;
		pointer-events: none;
		inset: var(--place-top) clamp(0.75rem, 1.5vw, 1.5rem) var(--foot, 3.25rem);
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr) var(--side);
		gap: 1.25rem;
	}
	.talk.full {
		--side: clamp(20rem, 37%, 34rem);
	}
	.talk > * {
		pointer-events: auto;
	}
	/* It stands on the lower edge of the window, so what is read in later would push the rest of it up. It waits for its end, but not long: on a slow line what is there is seen. */
	.talk:not(:has(> .side > [data-whole])) {
		animation: waits 0.8s;
	}
	@keyframes waits {
		from,
		to {
			visibility: hidden;
		}
	}
	.bubble {
		position: relative;
		place-self: end;
		display: flex;
		flex-direction: column;
		width: min(54rem, 100%);
		min-height: 5.5rem;
		max-height: calc(54svh - var(--foot, 3.25rem) - var(--above) / 2);
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* To who speaks, in the middle of the window: half of it, without the edge, the questions and the gap. */
	.bubble::before {
		content: '';
		position: absolute;
		top: -0.85rem;
		right: calc(50vw - clamp(0.75rem, 1.5vw, 1.5rem) - 1.25rem - 0.9rem - clamp(18rem, 30vw - 0.9rem, 24rem));
		width: 1.8rem;
		height: 1rem;
		background: inherit;
		clip-path: polygon(50% 0, 100% 100%, 0 100%);
	}
	.who {
		position: absolute;
		top: -1rem;
		left: 1.4rem;
		margin: 0;
		padding: 0.15rem 1rem;
		border-radius: 1.2rem;
		font-size: 1rem;
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
	.says {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 1.4rem 1.6rem 0.8rem;
	}
	.says::after {
		content: '';
		display: block;
		clear: both;
	}
	img {
		float: inline-end;
		width: min(14rem, 38%);
		height: auto;
		margin: 0 0 0.5rem 1rem;
		border-radius: 1rem;
		background: var(--button);
	}
	.piece {
		margin: 0;
	}
	.piece + .piece {
		margin-block-start: 0.7rem;
	}
	.piece :global(p) {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.6;
		word-break: auto-phrase;
		text-wrap: pretty;
	}
	.piece :global(p:is(.note, .part, .unknown)) {
		font-size: 1rem;
	}
	h2 {
		margin: 0 0 0.2rem;
		font-size: 1rem;
		color: var(--go);
	}
	blockquote {
		padding-inline-start: 0.9rem;
		border-inline-start: 0.25rem solid var(--go);
	}
	small {
		display: block;
		color: var(--ink-quiet);
	}
	.maybe {
		margin-inline-start: 0.5rem;
		padding: 0.05rem 0.6rem;
		border-radius: 1rem;
		font-size: 0.875rem;
		font-style: normal;
		background: var(--chosen);
	}
	.turn {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 0 0.9rem 0.7rem;
		color: var(--ink-quiet);
	}
	.turn[hidden] {
		display: none;
	}
	.turn button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0 1.2rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
	.turn .before {
		padding: 0;
		color: var(--ink);
		background: var(--chosen);
	}
	.turn button:disabled {
		visibility: hidden;
	}
	.turn svg {
		width: 1.2rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.ways {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0.25rem 1.6rem 0.9rem;
		list-style-type: '';
	}
	.ways li {
		margin: 0;
	}
	.ways a {
		display: grid;
		align-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0.3rem 1.1rem;
		border-radius: 1.5rem;
		font-weight: 700;
		line-height: 1.3;
		text-decoration: none;
		color: var(--on-dark);
		background: var(--go);
	}
	.ways a:hover {
		color: var(--ink);
		background: var(--chosen);
	}
	.ways a small {
		color: inherit;
	}
	/* The sign with the fold stands at the end, and what it opens lies above it. */
	.side {
		align-self: end;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr) auto;
		gap: 0.6rem 0.5rem;
		/* The button that closes a place of the island stands above it. */
		max-height: calc(100% - 4rem);
		min-height: 0;
	}
	.full .side {
		grid-template-rows: minmax(0, 1fr) fit-content(40%);
	}
	.asks {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
		min-height: 0;
	}
	.side > :global([data-about]) {
		grid-column: 2;
		align-self: end;
	}
	.below {
		grid-column: 1 / -1;
		min-height: 6rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 0.9rem 1rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* Nothing is known that belongs there. */
	.below:not(:has(:global(* *))) {
		display: none;
	}
	/* More follows. Its lower edge is where one sees the end of the box. */
	:is(.says, .below):global([data-more])::before {
		content: '\25BC' / '';
		float: inline-end;
		position: sticky;
		z-index: 1;
		top: calc(100% - 1.5rem);
		width: 100%;
		height: 0;
		font-size: 0.875rem;
		text-align: end;
		color: var(--go);
	}
	:is(.says, .below):focus-visible {
		outline: 3px solid var(--go);
		outline-offset: -3px;
		border-radius: 1.6rem;
	}
	@media (max-width: 52rem) {
		.talk,
		.talk.full {
			inset: auto 0.75rem 0.75rem;
			display: flex;
			flex-direction: column;
			gap: 0.6rem;
			/* The face and the shoulders stay in sight: it begins below 45 % of the window. */
			max-height: min(54.9% - 0.75rem, 100% - var(--place-top) - 2.5rem);
		}
		/* The answer comes first: the questions take what it leaves, and at least two rows. */
		.bubble {
			flex: 0 1 auto;
			width: 100%;
			max-height: none;
		}
		.bubble::before {
			right: auto;
			left: 50%;
			translate: -50%;
		}
		.side {
			flex: 1 100000 auto;
			align-self: stretch;
			min-height: 6.25rem;
			max-height: none;
		}
		.full .bubble {
			max-height: 34svh;
		}
		.full .side {
			min-height: min(14rem, (100svh - var(--above)) * 0.265);
			grid-template-rows: minmax(5rem, 1fr) fit-content(calc((100svh - var(--above)) * 0.1));
		}
		.below {
			min-height: 5rem;
		}
		.says {
			padding: 1.2rem 1.1rem 0.5rem;
		}
		.ways {
			padding-inline: 1.1rem;
			padding-block-end: 0.6rem;
		}
		.piece :global(p) {
			font-size: 1.125rem;
			line-height: 1.55;
		}
	}
	/* Very large letters, or a window as low as a hand: then the page moves. */
	@media (max-height: 26rem) {
		.talk:nth-child(n) {
			position: static;
			display: block;
			max-height: none;
			margin: 1.5rem auto 0;
		}
		.bubble,
		.side:nth-child(n) {
			max-height: none;
			margin-block-end: 0.75rem;
		}
		.says,
		.below {
			overflow: visible;
		}
	}
	@media print {
		.talk:nth-child(n) {
			position: static;
			display: block;
			max-height: none;
		}
		.bubble,
		.side:nth-child(n) {
			max-height: none;
		}
		.says,
		.below {
			overflow: visible;
		}
	}
</style>
