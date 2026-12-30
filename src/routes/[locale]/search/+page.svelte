<script lang="ts">
	import screen from '../../../client/screen.ts?worker&url';
	import { resolve } from '$app/paths';
	import { backTo } from '../../../lib/back.ts';
	import AboutPage from '../../../lib/components/AboutPage.svelte';
	import GamePane from '../../../lib/components/GamePane.svelte';
	import GameScreen from '../../../lib/components/GameScreen.svelte';
	import SearchAnswer from '../../../lib/components/SearchAnswer.svelte';
	import SearchGroups from '../../../lib/components/SearchGroups.svelte';
	import SearchResults from '../../../lib/components/SearchResults.svelte';
	import SiteSearch from '../../../lib/components/SiteSearch.svelte';
	import { messagesFor } from '../../../lib/messages.ts';
	import { pageContext } from '../../../lib/page-context.ts';
	import { siteQuery } from '../../../lib/search-address.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const m = $derived(messagesFor(data.locale).messages);
	const content = $derived(data.content);
	const conditions = $derived(content.conditions);
	/** A result leads back to this search. */
	const back = $derived(backTo('search', siteQuery(conditions, content.paging.page, content.release)));
	const page = $derived(pageContext(data.locale, m, content.texts, back));
	const here = $derived(resolve('/[locale]/search', { locale: data.locale }));
	/** What stands above the others is not said twice. */
	const rest = $derived({ ...content, results: content.results.filter(({ ref }) => ref.type !== data.answer?.of || ref.id !== data.answer.id) });
	/** The title is read out after every step, so it says what was found. */
	const part = $derived(
		(conditions.text && `: ${conditions.text}`) +
			(conditions.text && !content.tooLong ? ` (${m.search.count(content.total)})` : '') +
			(content.paging.page > 1 ? ` – ${m.pageNumber(content.paging.page)}` : '')
	);
</script>

<!-- From here to a result and back without a new page. Without it each link is one. -->
<svelte:head><title>{m.search.site}{part} – {m.site}</title><script type="module" src={screen}></script></svelte:head>

{#snippet list()}
	<div class={{ answered: data.answer }}>
		{#if data.answer}<SearchAnswer answer={data.answer} {page} />{/if}
		<SearchGroups content={rest} answered={data.answer !== null} pictures={data.pictures} faces={data.faces} {page} />
	</div>
{/snippet}
<GameScreen form="menu" wide>
	<GamePane name="list" key={siteQuery(conditions) || 'all'} label={m.search.site}>
		<h1 class="raw">{m.search.site}</h1>
		{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
		{#key siteQuery(conditions)}
			<SiteSearch locale={data.locale} {m} {conditions} tooLong={content.tooLong} />
		{/key}
		{#if conditions.text === ''}
			{#if content.ignored}<p>{m.search.ignored}</p>{/if}
			<p>{m.search.enter}</p>
		{:else}
			<div class="found">
				<SearchResults
					{content}
					conditional
					{list}
					clear={here}
					hrefOf={(n) => here + siteQuery(conditions, n, content.release) + '#found'}
					nearHref={(text) => here + siteQuery({ ...conditions, text }) + '#found'}
					{page}
				/>
			</div>
		{/if}
		<AboutPage {page} />
	</GamePane>
</GameScreen>

<style>
	/* How many there are is for those who ask. */
	.found > :global(#found) {
		margin: 0.35rem 0 0;
		font-size: 0.8125rem;
		font-weight: 400;
		color: var(--quiet);
	}
	@media (min-width: 70rem) {
		.answered {
			display: grid;
			grid-template-columns: 26rem minmax(0, 1fr);
			align-items: start;
			gap: 1.25rem;
		}
	}
</style>
