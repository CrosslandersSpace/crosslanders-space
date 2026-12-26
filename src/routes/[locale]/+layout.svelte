<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Footer from '../../lib/components/Footer.svelte';
	import SiteSearch from '../../lib/components/SiteSearch.svelte';
	import { LOCALE_NAMES, LOCALES } from '../../lib/contracts/locales.ts';
	import { messagesFor } from '../../lib/messages.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const path = $derived(page.params.path ?? '');
	const searching = $derived(page.route.id === '/[locale]/search');
	/** The home page and the search page have the whole form. */
	const compact = $derived(!searching && page.route.id !== '/[locale]');
</script>

<div lang={text.language}>
	<a class="skip" href="#content">{m.skip}</a>
	<header>
		<a href={resolve('/[locale]', { locale: data.locale })}>{m.site}</a>
		<p>{m.unofficial}</p>
		{#if text.fallback}<p>{m.notTranslated}</p>{/if}
		<nav aria-label={m.language}>
		<details>
			<summary>{m.language}: {LOCALE_NAMES[data.locale]}</summary>
			<ul>
				{#each LOCALES as locale (locale)}
					<li>
						<!-- The same page in another language: the ID and the page of a list stay. -->
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus the query -->
						<a
							href={(searching
								? resolve('/[locale]/search', { locale })
								: path
									? resolve('/[locale]/[...path]', { locale, path })
									: resolve('/[locale]', { locale })) + page.url.search}
							lang={locale}
							aria-current={locale === data.locale ? 'true' : undefined}
							data-sveltekit-reload>{LOCALE_NAMES[locale]}</a
						>
					</li>
				{/each}
			</ul>
		</details>
		</nav>
		{#if compact}<SiteSearch locale={data.locale} {m} compact />{/if}
	</header>
	<main id="content" tabindex="-1">{@render children()}</main>
	<!-- A page brings the release of its own content. -->
	<Footer {m} release={page.data.release} outage={page.data.outage} />
</div>
