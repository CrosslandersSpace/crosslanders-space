<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { ResultPage } from '../server/read-model/search-results.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import PageLinks from './PageLinks.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `conditional`: there is something to take back. `types`: the results are of different types. */
	let {
		content,
		conditional,
		types = false,
		own = false,
		clear,
		hrefOf,
		page
	}: {
		content: ResultPage;
		conditional: boolean;
		types?: boolean;
		/** The reader can note something about each of them. The script finds its place by the ID. */
		own?: boolean;
		clear: string;
		hrefOf: (page: number) => string;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const typeOf = ({ type, id }: ResultPage['results'][number]['ref']) =>
		m.search.types[type === 'quest' && content.texts.errands.includes(id) ? 'errand' : type];
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<h2>{m.search.results}{#if !content.tooLong}: <Digits text={m.search.count(content.total)} {page} />{/if}</h2>
{#if content.restarted}<p role="status">{m.search.restarted}</p>{/if}
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.tooLong}
	<p id="search-problem">{m.search.tooLong(MAX_TEXT)}</p>
{:else if content.total === 0}
	<p>{m.search.nothing}</p>
	{#if conditional}<p>{m.search.nothingAdvice}</p>{/if}
{:else}
	<ul class="results">
		{#each content.results as { ref, match, twin, categories, methods, quest } (ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref }} {page} />
				{#if own}<span class="own" data-record="{ref.type}:{ref.id}"></span>{/if}
				{#if match}
					<p>
						{m.search.foundAs(LOCALE_NAMES[match.locale])}
						<span lang={match.locale}>{match.text}</span>
					</p>
				{/if}
				{#if types || categories.length > 0}
					<ul class="tags note" aria-label={types ? m.search.type : m.search.categories}>
						{#if types}<li>{typeOf(ref)}</li>{/if}
						{#if quest && page.kindOf(quest.questKind)}<li><GameText word={page.kindOf(quest.questKind)} {page} /></li>{/if}
						{#each categories as label, i (i)}<li><GameText word={page.labelOf(label)} {page} /></li>{/each}
					</ul>
				{/if}
				{#if twin}
					<p class="note">
						{m.search.sameName(ref.id)}
						{#if methods}
							{m.search.method}: {methods.map((k) => m.method[k]).join(m.search.between) || m.unknown}
						{:else if quest?.giver}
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
