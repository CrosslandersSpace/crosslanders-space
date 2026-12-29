<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { categoryWords, sameNameWords } from '../same-name.ts';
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
	import type { Tile } from '../server/read-model/tiles.ts';
	import TargetLink from './TargetLink.svelte';
	import TileFoot from './TileFoot.svelte';

	/** `conditional`: there is something to take back. `types`: the results are of different types. */
	let {
		content,
		conditional,
		types = false,
		own = false,
		pictures,
		icons = {},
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
		types?: boolean;
		/** The reader can note something about each of them. The script finds its place by the ID. */
		own?: boolean;
		/** Then each is a tile, with the picture that there is of it. */
		pictures?: Record<string, Picture>;
		/** Where there is none: what kind of thing it is. */
		icons?: Record<string, ItemKind>;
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
	const typeOf = ({ type, id }: ResultPage['results'][number]['ref']) =>
		m.search.types[type === 'quest' && content.texts.errands.includes(id) ? 'errand' : type];
	/** What the game calls these says already that it is an errand. */
	const SAYS_TYPE = ['errand', 'errand_teaching'];
	const kindOf = (quest: ResultPage['results'][number]['quest']) => quest && page.kindOf(quest.questKind);
	const saysType = (quest: ResultPage['results'][number]['quest']) => quest !== null && SAYS_TYPE.includes(quest.questKind) && kindOf(quest) !== null;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<!-- The forms and the steps of the list lead here, past the form that is above it on every page. -->
<h2 id="found">{m.search.results}{#if !content.tooLong}: <Digits text={m.search.count(content.total)} {page} />{/if}</h2>
{#if content.restarted}<p role="status">{m.search.restarted}</p>{/if}
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.tooLong}
	<p id="search-problem">{m.search.tooLong(MAX_TEXT)}</p>
{:else if content.total === 0}
	<p>{m.search.nothing}</p>
	<NearNames names={content.near} hrefOf={nearHref} {page} />
	{#if conditional}<p>{m.search.nothingAdvice}</p>{/if}
{:else}
	<ul class="results" data-look={pictures && 'tiles'}>
		{#each content.results as { ref, match, twin, categories, methods, quest } (ref.id)}
			<li>
				<!-- The name stands below it. -->
				{#if pictures?.[ref.id]}<img src={pictures[ref.id]!.path} width={pictures[ref.id]!.width} height={pictures[ref.id]!.height} alt="" loading="lazy" />{:else if pictures && shades[ref.id]}<svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill={shades[ref.id]} stroke="currentColor" /></svg>{:else if pictures}<ItemIcon kind={icons[ref.id] ?? 'other'} />{/if}
				<TargetLink target={{ state: 'resolved', ref }} current={chosen === ref.id} narrow={pictures !== undefined} {page} />
				{#if pictures && tiles[ref.id]}<TileFoot tile={tiles[ref.id]!} {small} {page} />{/if}
				{#if own}<span class="own" data-record="{ref.type}:{ref.id}"></span>{/if}
				{#if match}<FoundAs {match} {page} />{/if}
				{#if types || (categories.length > 0 && (!pictures || twin))}
					<ul class="tags note" aria-label={types ? m.search.type : m.search.categories}>
						{#if types && !saysType(quest)}<li>{typeOf(ref)}</li>{/if}
						{#if kindOf(quest)}<li><GameText word={kindOf(quest)} {page} /></li>{/if}
						{#each categoryWords(page, categories) as word, i (i)}<li><GameText {word} {page} /></li>{/each}
					</ul>
				{/if}
				{#if twin}
					<p class="note">
						{sameNameWords(m, methods)}
						{#if quest?.giver}
							{m.giver}: <TargetLink target={quest.giver} {page} />
						{/if}
					</p>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if conditional}<p class="links"><a href={clear}>{m.search.clear}</a></p>{/if}
<PageLinks paging={content.paging} label={m.search.results} {hrefOf} {m} />

<!-- For all: a class of this file alone would tell these lists from those that the script makes. -->
<style>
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
		[data-look='tiles'] .tags {
			justify-content: center;
			column-gap: 0.6rem;
			line-height: 1.4;
		}
	}
</style>
