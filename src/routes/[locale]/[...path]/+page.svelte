<script lang="ts">
	import { resolve } from '$app/paths';
	import EntityDetail from '../../../lib/components/EntityDetail.svelte';
	import Progression from '../../../lib/components/Progression.svelte';
	import RecordCard from '../../../lib/components/RecordCard.svelte';
	import TargetLink from '../../../lib/components/TargetLink.svelte';
	import { messagesFor } from '../../../lib/messages.ts';
	import { pageContext } from '../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const content = $derived(data.content);
	const page = $derived(
		pageContext(
			data.locale,
			m,
			content.kind === 'not_connected' ? { texts: [], templates: [], labels: [] } : content.texts
		)
	);
	const here = $derived(
		resolve('/[locale]/[...path]', { locale: data.locale, path: data.view.path })
	);
	const viewTitle = $derived(data.view.title[text.language]);
	const title = $derived(
		content.kind === 'entity' ? (page.nameOf(content.entity) ?? m.unknown) : viewTitle
	);
</script>

<svelte:head><title>{title} – {m.site}</title></svelte:head>

<article data-view={data.view.id}>
	<h1>{title}</h1>
	{#if content.kind === 'not_connected'}
		<p>{m.notConnected}</p>
	{:else}
		<p class="note">{m.sampleData}</p>
		{#if content.kind === 'entity'}
			<EntityDetail entity={content.entity} omitted={content.omitted} {page} />
			{#each content.progressions as progression (progression.id)}
				<Progression {progression} {page} />
			{/each}
		{:else}
			{#if content.kind === 'links'}
				<ul class="links">
					{#each content.refs as ref (ref.id)}
						<li><TargetLink target={{ state: 'resolved', ref }} {page} /></li>
					{/each}
				</ul>
				{#if content.unnamed > 0}<p>{m.unnamed(content.unnamed)}</p>{/if}
			{:else}
				{#each content.records as record, i (`${content.paging.page}/${i}`)}
					<RecordCard {record} {page} />
				{/each}
			{/if}
			{#if content.paging.pages > 1}
				<nav class="paging" aria-label={m.pages}>
					{#if content.paging.page > 1}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `here` is resolved -->
						<a href="{here}?page={content.paging.page - 1}" rel="prev">{m.previous}</a>
					{/if}
					<span>{content.paging.page} / {content.paging.pages}</span>
					{#if content.paging.page < content.paging.pages}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `here` is resolved -->
						<a href="{here}?page={content.paging.page + 1}" rel="next">{m.next}</a>
					{/if}
				</nav>
			{/if}
		{/if}
	{/if}
</article>
