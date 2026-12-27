<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { readBack } from '../../lib/back.ts';
	import BackLink from '../../lib/components/BackLink.svelte';
	import Failure from '../../lib/components/Failure.svelte';
	import TooMany from '../../lib/components/TooMany.svelte';
	import { isLocale } from '../../lib/contracts/locales.ts';
	import { resolveView } from '../../lib/contracts/views.ts';
	import { messagesFor } from '../../lib/messages.ts';

	const locale = $derived(isLocale(page.params.locale) ? page.params.locale : 'en');
	const m = $derived(messagesFor(locale).messages);
	/** The list that the address belongs to. */
	const view = $derived(resolveView(page.params.path ?? '')?.view);
</script>

{#if page.error?.wait}
	<TooMany {locale} wait={page.error.wait} {m} />
{:else}
	<Failure status={page.status} outage={page.error?.outage} notShown={page.error?.notShown} noArticles={page.error?.noArticles} {m} />
	<!-- Without data the list would be missing too. -->
	{#if page.status === 404 && !page.error?.outage}
		{#if view}
			<BackLink from={readBack(page.url.searchParams)} {view} page={{ m, locale }} />
		{:else}
			<p class="links"><a href={resolve('/[locale]', { locale })}>{m.home}</a></p>
		{/if}
	{/if}
{/if}
