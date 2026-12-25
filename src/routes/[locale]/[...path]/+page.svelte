<script lang="ts">
	import EntityDetail from '../../../lib/components/EntityDetail.svelte';
	import Slots from '../../../lib/components/Slots.svelte';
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
	const viewTitle = $derived(data.view.title[text.language]);
	const title = $derived(
		content.kind === 'entity' ? (page.nameOf(content.entity) ?? m.unknown) : viewTitle
	);
	const named = $derived(
		content.kind === 'list' ? content.entities.filter((e) => page.nameOf(e) !== null) : []
	);
</script>

<svelte:head><title>{title} – {m.site}</title></svelte:head>

<article data-view={data.view.id}>
	<h1>{title}</h1>
	{#if content.kind === 'not_connected'}
		<p>{m.notConnected}</p>
	{:else}
		<p>{m.sampleData}</p>
		{#if content.kind === 'entity'}
			<EntityDetail entity={content.entity} {page} />
		{:else}
			{#if data.view.id === 'I03V'}<h2>{m.collections}</h2>{/if}
			<ul>
				{#each named as entity (entity.id)}
					<li>
						<TargetLink
							target={{ state: 'resolved', ref: { type: entity.type, id: entity.id } }}
							{page}
						/>
						{#if entity.type === 'collection'}
							<h3>{m.contents}</h3>
							<ul>
								{#each entity.items ?? entity.members ?? [] as target, i (i)}
									<li><TargetLink {target} {page} /></li>
								{/each}
							</ul>
							<h3>{m.rewards}</h3>
							<Slots
								slots={(entity.rewards ?? []).map((r) => ({
									kind: 'target',
									conditional: false,
									tags: null,
									...r
								}))}
								{page}
							/>
						{/if}
					</li>
				{/each}
			</ul>
			{#if content.entities.length > named.length}
				<p>{m.unnamed(content.entities.length - named.length)}</p>
			{/if}
		{/if}
	{/if}
</article>
