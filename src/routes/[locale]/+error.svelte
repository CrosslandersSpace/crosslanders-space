<script lang="ts">
	import { page } from '$app/state';
	import Failure from '../../lib/components/Failure.svelte';
	import { isLocale } from '../../lib/contracts/locales.ts';
	import { messagesFor } from '../../lib/messages.ts';

	const m = $derived(messagesFor(isLocale(page.params.locale) ? page.params.locale : 'en').messages);
</script>

<Failure status={page.status} outage={page.error?.outage} notShown={page.error?.notShown} noArticles={page.error?.noArticles} {m} />
