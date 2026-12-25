<script lang="ts">
	import { page } from '$app/state';
	import { isLocale } from '../lib/contracts/locales.ts';
	import { messagesFor } from '../lib/messages.ts';

	const m = $derived(messagesFor(isLocale(page.params.locale) ? page.params.locale : 'en').messages);
</script>

<main>
	<h1>{page.status}</h1>
	<!-- Never the error itself: it may contain internal details. -->
	<p>{page.status === 404 ? m.notFound : m.failed}</p>
</main>
