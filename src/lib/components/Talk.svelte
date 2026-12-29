<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Locale } from '../contracts/locales.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Portrait } from '../server/editorial/stories.ts';
	import type { Piece } from '../talk/sayings.ts';
	import AboutPage from './AboutPage.svelte';
	import ArticleBlock from './ArticleBlock.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * What a resident says, in a bubble, and below it what one can ask or do next. The script shows one piece at a time;
	 * without it they stand one below the other. Lies in a GameScreen. `heading`: what was asked. `face`: of whom it is about.
	 * `children`: the choices; they get the sign with the fold, for the end of their row. `doubts`: for that fold, and `about` what else belongs there. `below`: more than a few choices, which moves in itself.
	 */
	let {
		who,
		whoIn,
		pieces,
		heading = null,
		face = null,
		doubts = [],
		page,
		about,
		below,
		children
	}: { who: string; /** The language of that name, if it is a word of the game. */ whoIn?: Locale | undefined; pieces: Piece[]; heading?: { words: string; lang?: Locale | undefined } | null; face?: Portrait | null; doubts?: string[]; page: PageContext; about?: Snippet; below?: Snippet; children: Snippet<[Snippet]> } = $props();
	const m = $derived(page.m.talk);
	const quoted = (piece: Piece | undefined) => piece !== undefined && !piece.block && piece.quote === true;
	const putAll = () => [page.m.talk.own, ...doubts, ...(pieces.some((p) => !p.block && !p.hint && p.sure === false) ? [page.m.articles.unconfirmed] : []), ...pieces.flatMap((piece) => (piece.hint ? [...(piece.hint.complete ? [] : [piece.filled ? page.m.systems.template : page.m.incompleteHint]), ...(piece.hint.parts.some((p) => 'text' in p && p.inferred) ? [page.m.inferredHint] : [])] : []))].forEach((words) => putAside(words, []));
	putAll();
</script>

{#snippet fold()}<AboutPage mark {page}>{@render about?.()}</AboutPage>{/snippet}
<div class={['talk', { full: below }]}>
	<div class="bubble">
		<p class="who" lang={whoIn}>{who}</p>
		<div class="says" data-says>
			{#if face}<img src={face.path} width={face.width} height={face.height} alt="" />{/if}
			{#if heading}<h2 lang={heading.lang}>{heading.words}</h2>{/if}
			<div class="words">
				{#each pieces as piece, i (i)}
					<svelte:element this={quoted(piece) ? 'blockquote' : 'div'} class="piece" data-piece>
						{#if piece.title}<h2 lang={piece.lang}>{piece.title}</h2>{/if}
						{#if piece.block}<ArticleBlock block={piece.block} lang={piece.lang} {page} />
						{:else}
							{#if piece.quote && !quoted(pieces[i - 1])}<small>{m.quote}</small>{/if}
							{#if piece.hint}<p>{#each piece.hint.parts as part, j (j)}{#if 'text' in part}<span class={{ inferred: part.inferred }} lang={part.fallback ?? page.locale}>{part.text}</span>{:else}<span class="unknown">[{piece.filled ? page.m.systems.gap : page.m.gap[part.gap]}]</span>{/if}{/each}</p>
							{:else}<p>{#each piece.parts as part, j (j)}{#if typeof part === 'string'}<span lang={piece.lang}>{part}</span>{:else}<TargetLink target={part.target} {page} />{/if}{/each}{#if piece.sure === false}<i class="maybe">{m.maybe}</i>{/if}</p>{/if}
						{/if}
					</svelte:element>
				{/each}
			</div>
		</div>
		<!-- The script shows it, if there is more than one piece. -->
		<div class="turn" data-turn hidden>
			<button type="button" class="before" data-turn-by="-1" aria-label={m.before}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg></button>
			<span data-at aria-hidden="true"></span>
			<button type="button" data-turn-by="1">{m.next}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
		</div>
	</div>
	{#if below}<div class="below">{@render below()}</div>{/if}
	{@render children(fold)}
</div>

<style>
	.talk {
		position: absolute;
		pointer-events: auto;
		left: 50%;
		bottom: 1.25rem;
		translate: -50%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
		width: min(54rem, 100% - 1.5rem);
		/* Who speaks stays in sight, down to the feet. */
		max-height: min(42%, 100% - var(--place-top) - 2.5rem);
	}
	.talk:is(.full, :where(:has(> :global(.choices ~ :is(.choices, form))))) {
		max-height: min(54%, 100% - var(--place-top) - 2.5rem);
	}
	.bubble {
		position: relative;
		flex: 0 1000 auto;
		display: flex;
		flex-direction: column;
		width: 100%;
		min-height: 6.5rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* To who speaks. */
	.bubble::before {
		content: '';
		position: absolute;
		top: -0.85rem;
		left: 50%;
		translate: -50%;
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
	/* Another piece is shown. A screen reader still finds this one in its place. */
	.piece:global([data-off]) {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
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
	.below {
		flex: 1 1 auto;
		width: 100%;
		min-height: 9rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 0.9rem 1rem;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* What is said keeps the larger part; beside it on a wide window, so that both can be read. */
	.full .bubble {
		min-height: 7.5rem;
	}
	.full .below {
		flex: 1 5000 auto;
		min-height: 6rem;
	}
	/* Nothing is known that belongs there. */
	.below:not(:has(:global(* *))) {
		display: none;
	}
	@media (min-width: 52.01rem) {
		.talk.full {
			display: grid;
			grid-template: minmax(0, 1fr) / 1fr 1fr;
			grid-auto-rows: auto;
			justify-items: center;
			align-items: stretch;
			width: min(66rem, 100% - 1.5rem);
			max-height: min(46%, 100% - var(--place-top) - 2.5rem);
		}
		.talk.full > :global(:not(.bubble, .below)) {
			grid-column: 1 / -1;
		}
		.full:not(:has(> .below :global(* *))) .bubble {
			grid-column: 1 / -1;
		}
		/* Who speaks stands between the two. */
		.full:has(> .below :global(* *)) .bubble::before {
			left: calc(100% - 2.2rem);
		}
		.full :is(.bubble, .below) {
			min-height: 0;
		}
	}
	/* What is asked stays in sight; a very long answer moves in its bubble. */
	.talk > :global(.choices) {
		flex: 0 1 auto;
		min-height: 7rem;
	}
	.says:focus-visible {
		outline: 3px solid var(--go);
		outline-offset: -3px;
		border-radius: 1.6rem;
	}
	@media (max-width: 52rem) {
		.talk {
			bottom: 0.75rem;
			gap: 0.6rem;
			max-height: min(48%, 100% - var(--place-top) - 2.5rem);
		}
		.talk:is(.full, :where(:has(> :global(.choices ~ :is(.choices, form))))) {
			max-height: min(64%, 100% - var(--place-top) - 2.5rem);
		}
		.bubble {
			min-height: 5.5rem;
		}
		.says {
			padding: 1.2rem 1.1rem 0.5rem;
		}
		.piece :global(p) {
			font-size: 1.125rem;
			line-height: 1.55;
		}
	}
	/* With tabs it is a page of facts: it takes the height that it needs before anything in it moves. */
	.talk.full:has(> .below :global([data-tabs])) {
		max-height: calc(100% - var(--place-top) - 2.5rem);
	}
	/* Very large letters, or a window as low as a hand: then the page moves. */
	@media (max-height: 26rem) {
		.talk:nth-child(n) {
			position: static;
			translate: none;
			max-height: none;
			margin: 1.5rem auto 0;
		}
		.says,
		.below {
			overflow: visible;
		}
	}
	@media print {
		.talk:nth-child(n) {
			position: static;
			translate: none;
			max-height: none;
		}
		.says,
		.below {
			overflow: visible;
		}
	}
</style>
