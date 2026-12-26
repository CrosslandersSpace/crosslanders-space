<script lang="ts">
	import { resolve } from '$app/paths';
	import SiteSearch from '../../lib/components/SiteSearch.svelte';
	import { AXES, VIEWS } from '../../lib/contracts/views.ts';
	import { messagesFor } from '../../lib/messages.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
</script>

<svelte:head><title>{text.messages.site}</title></svelte:head>

<h1>{text.messages.home}</h1>
{#if data.outage}<p class="note">{text.messages.outage[data.outage]}</p>{/if}
<SiteSearch locale={data.locale} m={text.messages} />
{#each AXES as axis (axis)}
	<nav aria-labelledby={axis}>
		<h2 id={axis}>{text.messages.axes[axis]}</h2>
		<ul>
			{#each VIEWS.filter((v) => v.axis === axis && v.entityId !== 'required') as view (view.id)}
				<li>
					<a href={resolve('/[locale]/[...path]', { locale: data.locale, path: view.path })}
						>{view.title[text.language]}</a
					>
				</li>
			{/each}
		</ul>
	</nav>
{/each}
