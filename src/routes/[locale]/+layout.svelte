<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Backdrop from '../../lib/components/Backdrop.svelte';
	import Footer from '../../lib/components/Footer.svelte';
	import SiteMenu from '../../lib/components/SiteMenu.svelte';
	import SiteSearch from '../../lib/components/SiteSearch.svelte';
	import { LOCALE_NAMES, LOCALES } from '../../lib/contracts/locales.ts';
	import { viewById } from '../../lib/contracts/views.ts';
	import { said } from '../../lib/languages/plaza.ts';
	import { messagesFor } from '../../lib/messages.ts';
	import { TEST_SITE } from '../../lib/test-site/mode.ts';
	import { readText } from '../../lib/search-address.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const records = viewById('I03V');
	const path = $derived(page.params.path ?? '');
	const searching = $derived(page.route.id === '/[locale]/search');
	/** The front page: the place itself fills the window. */
	const island = $derived(page.status === 200 && page.route.id === '/[locale]');
	/** A page that is a screen of the game fills it too. */
	const room = $derived(page.status === 200 && (searching || page.data.beside || page.data.people || page.data.view?.id === 'I03V' || ['search', 'songs', 'world', 'guide', 'questions'].includes(page.data.content?.kind) || page.data.content?.entity?.type === 'quest' || page.route.id === '/[locale]/dialogue/[quest]'));
	/** The search page has the whole form, but not when there is an error instead. */
	const compact = $derived(page.status !== 200 || !searching);
	/** Between a word and what belongs to it, as the language writes it. A space at the end of a tag would be lost. */
	const colon = $derived(/^(ja|zh)/.test(text.language) ? '：' : text.language === 'fr' ? '\u00a0: ' : ': ');
	/** What was looked for is not typed again after an error. */
	const sought = $derived(page.status === 200 ? '' : readText(new URLSearchParams(page.url.search)).text);
</script>

<div class={['shell', { island }]} lang={text.language}>
	{#if !island}<Backdrop stills={data.stills} />{/if}
	<a class="skip" href="#content">{m.skip}</a>
	<header>
		<a class="site" href={resolve('/[locale]', { locale: data.locale })}>{m.site}</a>
		<!-- What the reader has noted and its backup are reached from everywhere. -->
		<a class="records-link" href={resolve('/[locale]/[...path]', { locale: data.locale, path: records.path })} aria-current={path === records.path ? 'page' : undefined}>{said(records.title, data.locale)}</a>
		{#if !TEST_SITE}<p>{m.unofficial}</p>{/if}
		<p data-partly>{m.notTranslated}</p>
		<SiteMenu locale={data.locale} {m} here={path} />
		<nav aria-label={m.language}>
		<details>
			<summary><span class="word">{m.language + colon}</span><span class="long" lang={data.locale}>{LOCALE_NAMES[data.locale]}</span><span class="short" lang={data.locale}>{data.locale.startsWith('zh') ? LOCALE_NAMES[data.locale].slice(0, 2) : data.locale.toUpperCase()}</span></summary>
			<ul>
				{#each LOCALES as locale (locale)}
					<li>
						<!-- The same page in another language: the ID and the page of a list stay. -->
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus the query -->
						<a
							href={(searching
								? resolve('/[locale]/search', { locale })
								: page.route.id === '/[locale]/rights'
									? resolve('/[locale]/rights', { locale })
								: page.route.id === '/[locale]/about'
									? resolve('/[locale]/about', { locale })
								: page.route.id === '/[locale]/dialogue/[quest]'
									? resolve('/[locale]/dialogue/[quest]', { locale, quest: page.params.quest! })
								: path
									? resolve('/[locale]/[...path]', { locale, path })
									: resolve('/[locale]', { locale })) + page.url.search}
							lang={locale}
							aria-current={locale === data.locale ? 'true' : undefined}>{LOCALE_NAMES[locale]}</a
						>
					</li>
				{/each}
			</ul>
		</details>
		</nav>
		{#if compact}<SiteSearch locale={data.locale} {m} compact conditions={{ text: sought, type: null }} />{/if}
	</header>
	<main id="content" tabindex="-1">{@render children()}</main>
	<!-- A page brings the release of its own content. -->
	<Footer {m} locale={data.locale} release={page.data.release} outage={page.data.outage} unread={page.data.unread} folded={island || room} />
</div>
