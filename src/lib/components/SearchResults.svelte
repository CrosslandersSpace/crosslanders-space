<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import { categoryWords, sameNameWords } from '../same-name.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { ResultPage } from '../server/read-model/search-results.ts';
	import Digits from './Digits.svelte';
	import FoundAs from './FoundAs.svelte';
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
		nearHref,
		page
	}: {
		content: ResultPage;
		conditional: boolean;
		types?: boolean;
		/** The reader can note something about each of them. The script finds its place by the ID. */
		own?: boolean;
		clear: string;
		hrefOf: (page: number) => string;
		/** The search for a name that is suggested. */
		nearHref: (text: string) => string;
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
	{#if content.near.length > 0}
		<h3 id="near">{m.search.near}</h3>
		<p>{m.search.nearNote}</p>
		<ul class="links" aria-labelledby="near">
			{#each content.near as { text, locale } (text)}
				<li>
					<a href={nearHref(text)}><span lang={locale}>{text}</span></a> {#if locale !== page.locale}(<span lang={locale}>{LOCALE_NAMES[locale]}</span>){/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if conditional}<p>{m.search.nothingAdvice}</p>{/if}
{:else}
	<ul class="results">
		{#each content.results as { ref, match, twin, categories, methods, quest } (ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref }} {page} />
				{#if own}<span class="own" data-record="{ref.type}:{ref.id}"></span>{/if}
				{#if match}<FoundAs {match} {page} />{/if}
				{#if types || categories.length > 0}
					<ul class="tags note" aria-label={types ? m.search.type : m.search.categories}>
						{#if types && !saysType(quest)}<li>{typeOf(ref)}</li>{/if}
						{#if kindOf(quest)}<li><GameText word={kindOf(quest)} {page} /></li>{/if}
						{#each categoryWords(page, categories) as word, i (i)}<li><GameText {word} {page} /></li>{/each}
					</ul>
				{/if}
				{#if twin}
					<p class="note">
						{sameNameWords(m, ref.id, methods)}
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
