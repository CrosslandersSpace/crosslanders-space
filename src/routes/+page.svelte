<script lang="ts">
	import { resolve } from '$app/paths';
	import Footer from '../lib/components/Footer.svelte';
	import { LOCALE_NAMES, LOCALES } from '../lib/contracts/locales.ts';
	import { MESSAGES } from '../lib/messages.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{MESSAGES.en.site}</title></svelte:head>

<main>
	<h1>{MESSAGES.en.site}</h1>
	<h2>{MESSAGES.en.chooseLanguage} / <span lang="ja">{MESSAGES.ja.chooseLanguage}</span></h2>
	<ul>
		{#each LOCALES as locale (locale)}
			<li><a href={resolve('/[locale]', { locale })} lang={locale}>{LOCALE_NAMES[locale]}</a></li>
		{/each}
	</ul>
</main>
<Footer m={MESSAGES.en} locale="en" release={data.release} outage={data.outage} />
