<script lang="ts">
	import { resolve } from '$app/paths';
	import { isLocale } from '../../../lib/contracts/locales.ts';
	import { RIGHTS_NAME } from '../../../lib/messages-rights.ts';
	import { messagesFor } from '../../../lib/messages.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const locale = $derived(isLocale(data.locale) ? data.locale : 'en');
	const m = $derived(messagesFor(locale).messages);
	const a = $derived(m.aboutSite);
</script>

<svelte:head><title>{a.title} – {m.site}</title></svelte:head>

<article>
	<h1>{a.title}</h1>
	<p><strong>{a.slogan}</strong></p>
	<p>{a.idea}</p>
	{#each a.parts as part (part.title)}
		<h2>{part.title}</h2>
		{#each part.text as line (line)}<p>{line}</p>{/each}
	{/each}
	<p>{a.more}</p>
	<p class="links"><a href={resolve('/[locale]/rights', { locale })} lang={locale}>{RIGHTS_NAME[locale]}</a></p>
</article>
