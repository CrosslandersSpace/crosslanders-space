<script lang="ts">
	import { resolve } from '$app/paths';
	import SearchResults from '../../../lib/components/SearchResults.svelte';
	import SiteSearch from '../../../lib/components/SiteSearch.svelte';
	import { messagesFor } from '../../../lib/messages.ts';
	import { pageContext } from '../../../lib/page-context.ts';
	import { siteQuery } from '../../../lib/search-address.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const m = $derived(messagesFor(data.locale).messages);
	const content = $derived(data.content);
	const conditions = $derived(content?.conditions);
	const page = $derived(content && pageContext(data.locale, m, content.texts));
	const here = $derived(resolve('/[locale]/search', { locale: data.locale }));
	/** The title is read out after every step, so it says what was found. */
	const part = $derived(
		content && conditions
			? (conditions.text && `: ${conditions.text}`) +
					(conditions.text && !content.tooLong ? ` (${m.search.count(content.total)})` : '') +
					(content.paging.page > 1 ? ` – ${m.pageNumber(content.paging.page)}` : '')
			: ''
	);
</script>

<svelte:head><title>{m.search.site}{part} – {m.site}</title></svelte:head>

<h1>{m.search.site}</h1>
{#if !content || !conditions || !page}
	<p>{m.notConnected}</p>
{:else}
	{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
	{#key siteQuery(conditions)}
		<SiteSearch locale={data.locale} {m} {conditions} tooLong={content.tooLong} />
	{/key}
	{#if conditions.text === ''}
		{#if content.ignored}<p>{m.search.ignored}</p>{/if}
		<p>{m.search.enter}</p>
	{:else}
		<SearchResults
			{content}
			conditional
			types
			clear={here}
			hrefOf={(n) => here + siteQuery(conditions, n)}
			{page}
		/>
	{/if}
{/if}
