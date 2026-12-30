<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { PageContext } from '../page-context.ts';
	import { categoryWords, sameNameWords, setFirst } from '../same-name.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ResultPage } from '../server/read-model/search-results.ts';
	import Digits from './Digits.svelte';
	import FoundAs from './FoundAs.svelte';
	import GameText from './GameText.svelte';
	import type { ItemKind } from '../contracts/web.ts';
	import ItemIcon from './ItemIcon.svelte';
	import NearNames from './NearNames.svelte';
	import PageLinks from './PageLinks.svelte';
	import type { SearchContent } from '../server/read-model/item-page.ts';
	import type { Tile } from '../server/read-model/tiles.ts';
	import TargetLink from './TargetLink.svelte';
	import TileFoot from './TileFoot.svelte';

	/** `conditional`: there is something to take back. `list`: in the place of the usual one, for results of different kinds. */
	let {
		content,
		conditional,
		list,
		total,
		instead,
		ways,
		own = false,
		compare = false,
		pictures,
		icons = {},
		parts = [],
		tiles = {},
		shades = {},
		small = {},
		clear,
		hrefOf,
		nearHref,
		chosen = null,
		page
	}: {
		content: ResultPage;
		conditional: boolean;
		list?: Snippet;
		/** If more is shown than the names that were found. */
		total?: number;
		/** What is said where no name was found. */
		instead?: Snippet | undefined;
		/** Where to go if there is nothing at all. */
		ways?: Snippet;
		/** The reader can note something about each of them. The script finds its place by the ID. */
		own?: boolean;
		/** They can be laid aside, to be seen beside each other. The script shows the marks. */
		compare?: boolean;
		/** Then each is a tile, with the picture that there is of it. */
		pictures?: Record<string, Picture>;
		/** Where there is none: what kind of thing it is. */
		icons?: Record<string, ItemKind>;
		/** Headings between the results. */
		parts?: SearchContent['parts'];
		/** What a tile says of the thing besides. */
		tiles?: Record<string, Tile>;
		/** The colour of a dye. */
		shades?: Record<string, string>;
		/** Of what things cost. */
		small?: Record<string, Picture>;
		clear: string;
		hrefOf: (page: number) => string;
		/** The search for a name that is suggested. */
		nearHref: (text: string) => string;
		/** The one that is open beside the list. */
		chosen?: string | null;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet lines(results: ResultPage['results'])}
	<ul class="results" data-look={pictures && 'tiles'}>
		{#each results as { ref, match, twin, categories, methods } (ref.id)}
			<li>
				<!-- The name stands below it. -->
				{#if pictures?.[ref.id]}<img src={pictures[ref.id]!.path} width={pictures[ref.id]!.width} height={pictures[ref.id]!.height} alt="" loading="lazy" />{:else if pictures && shades[ref.id]}<svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill={shades[ref.id]} stroke="currentColor" /></svg>{:else if pictures}<ItemIcon kind={icons[ref.id] ?? 'other'} />{/if}
				<TargetLink target={{ state: 'resolved', ref }} current={chosen === ref.id} narrow={pictures !== undefined} {page} />
				{#if pictures && tiles[ref.id]}<TileFoot tile={tiles[ref.id]!} {small} {page} />{/if}
				{#if compare}<button class="lay" type="button" data-compare={ref.id} aria-pressed="false" aria-label={m.compare.mark(page.spokenOf(ref) ?? m.unknown)} hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h8v14H3zm2 2v10h4V7zm8-2h8v14h-8z" /></svg></button>{/if}
				{#if own}<span class="own" data-record="{ref.type}:{ref.id}"></span>{/if}
				{#if match}<FoundAs {match} {page} />{/if}
				{#if pictures && twin}
					<!-- Its picture tells it apart first. One line of words, and all of them on its card. -->
					<p class="apart note">{#each categoryWords(page, setFirst(categories, tiles[ref.id]?.series)) as word, i (i)}{i > 0 ? m.search.between : ''}<GameText {word} {page} />{/each}{categories.length > 0 && methods?.length ? m.search.between : ''}{sameNameWords(m, methods)}</p>
				{:else if categories.length > 0 && !pictures}
					<ul class="tags note" aria-label={m.search.categories}>
						{#each categoryWords(page, categories) as word, i (i)}<li><GameText {word} {page} /></li>{/each}
					</ul>
				{/if}
				{#if twin && !pictures}
					<p class="note">{sameNameWords(m, methods)}</p>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}
<!-- The forms and the steps of the list lead here, past the form that is above it on every page. -->
<h2 id="found">{m.search.results}{#if !content.tooLong}: <Digits text={m.search.count(total ?? content.total)} {page} />{/if}</h2>
{#if content.restarted}<p role="status">{m.search.restarted}</p>{/if}
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.tooLong}
	<p id="search-problem">{m.search.tooLong(MAX_TEXT)}</p>
{:else if content.total === 0 && instead}{@render instead()}
{:else if content.total === 0}
	<p>{m.search.nothing}</p>
	<NearNames names={content.near} hrefOf={nearHref} {page} />
	{#if conditional}<p>{m.search.nothingAdvice}</p>{/if}
	{@render ways?.()}
{:else if list}{@render list()}
{:else}
	{#each parts.length > 0 ? parts : [{ from: 0, kind: null, name: null }] as { from, kind, name }, i (from)}
		{#if parts.length > 0}<h3 class="part">{#if name}<GameText word={page.labelOf(name)} {page} />{:else}{m.item.kinds[kind ?? 'other']}{/if}</h3>{/if}
		{@render lines(content.results.slice(from, parts[i + 1]?.from))}
	{/each}
{/if}
{#if conditional}<p class="links"><a href={clear}>{m.search.clear}</a></p>{/if}
<PageLinks paging={content.paging} label={m.search.results} {hrefOf} {m} />

<!-- For all: a class of this file alone would tell these lists from those that the script makes. -->
<style>
	.part {
		margin: 0.6rem 0 0.2rem;
		font-size: 1rem;
	}
	:global {
		[data-look='tiles'] {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
			gap: 1.5rem 1rem;
		}
		[data-look='tiles'] > li {
			position: relative;
			border: 0;
			padding: 0;
			display: flex;
			flex-direction: column;
			align-items: center;
			text-align: center;
		}
		[data-look='tiles'] :is(img, .kind-icon) {
			width: 100%;
			height: auto;
			aspect-ratio: 1;
			object-fit: contain;
		}
		[data-look='tiles'] .kind-icon {
			padding: 25%;
		}
		[data-look='tiles'] > li > a {
			font-weight: 700;
			justify-content: center;
		}
		/* The picture leads there too. */
		[data-look='tiles'] > li:has(img, .kind-icon) > a::before {
			content: '';
			position: absolute;
			inset: 0 0 auto;
			aspect-ratio: 1;
		}
		/* Across from the reader's own marks. Only its own disc hides something of the picture. */
		[data-look='tiles'] .lay:not([hidden]) {
			position: absolute;
			inset: 0 auto auto 0;
			display: grid;
			place-items: center;
			width: 2.75rem;
			height: 2.75rem;
			padding: 0;
			border: 0;
			color: var(--ink);
			background: none;
			cursor: pointer;
		}
		[data-look='tiles'] .lay svg {
			width: 1.6rem;
			height: 1.6rem;
			padding: 0.3rem;
			border-radius: 50%;
			aspect-ratio: 1;
			fill: currentColor;
			background: var(--button);
		}
		[data-look='tiles'] .lay:hover svg {
			background: var(--chosen);
		}
		[data-look='tiles'] .lay[aria-pressed='true'] svg {
			color: var(--on-dark);
			background: var(--go);
		}
		[data-look='tiles'] .apart {
			max-width: 100%;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
