<script lang="ts">
	import { page } from '$app/state';
	import Failure from '../../lib/components/Failure.svelte';
	import TooMany from '../../lib/components/TooMany.svelte';
	import { isLocale } from '../../lib/contracts/locales.ts';
	import { messagesFor } from '../../lib/messages.ts';

	const locale = $derived(isLocale(page.params.locale) ? page.params.locale : 'en');
	const m = $derived(messagesFor(locale).messages);
</script>

{#if page.error?.wait}
	<TooMany {locale} wait={page.error.wait} {m} />
{:else}
	<Failure status={page.status} outage={page.error?.outage} notShown={page.error?.notShown} noArticles={page.error?.noArticles} {m} />
{/if}
