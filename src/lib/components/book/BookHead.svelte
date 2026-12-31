<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type { BookWords } from '../../book/words.ts';
	import { LOCALE_NAMES, LOCALES, type Locale } from '../../contracts/locales.ts';
	import type { WebRelease } from '../../contracts/web.ts';
	import { messagesFor } from '../../messages.ts';
	import type { Outage } from '../../server/read-model/source.ts';
	import { TEST_SITE } from '../../test-site/mode.ts';
	import { TEST_WORDS } from '../../test-site/words.ts';
	import Footer from '../Footer.svelte';

	/** The one line above a page of the book: the way back, its name, and behind the mark all that other pages have in head and foot. */
	let { locale, lang, words, title, back, kind = null, release, outage, count, rest }: { locale: Locale; lang: string; words: BookWords; title: string; back: string; kind?: string | null; release: WebRelease | null; outage: Outage | null; count?: Snippet; rest: Snippet } = $props();
	const m = $derived(messagesFor(locale).messages);
</script>

<header class="book-head">
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the page -->
	<a class="back" href={back} aria-label={words.back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.500 7.500 12l7.500 7.500" /></svg></a>
	<h1>{title}</h1>
	{@render count?.()}
	<details class="about">
		<summary><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" /></svg><span class="raw">{words.menu}: </span>{#if TEST_SITE}<span class="raw" lang={locale} data-test-mark>{TEST_WORDS[locale].mark} {TEST_WORDS[locale].brief}</span>{/if}<span aria-hidden={TEST_SITE ? 'true' : undefined}>{TEST_SITE && locale !== lang ? TEST_WORDS[locale].mark : words.test}</span></summary>
		<div {lang}>
			<ul>
				{#each LOCALES as one (one)}
					<li><a href={kind === null ? resolve('/[locale]/book', { locale: one }) : resolve('/[locale]/book/[kind]/[[id]]', { locale: one, kind })} lang={one} aria-current={one === locale ? 'true' : undefined}>{LOCALE_NAMES[one]}</a></li>
				{/each}
			</ul>
			<Footer {m} {locale} {release} {outage} />
		</div>
	</details>
	{@render rest()}
</header>

<style>
	.book-head {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
	}
	.back {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		background: var(--ink);
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.back svg {
		width: 1.5rem;
		margin-right: 0.15rem;
		color: var(--on-dark);
	}
	h1 {
		margin: 0;
		font-size: 1.75rem;
		line-height: 1.1;
		white-space: nowrap;
	}
	.about {
		position: relative;
		flex: none;
		font-size: 0.8rem;
	}
	summary {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 2.75rem;
		padding: 0 0.4rem;
		border-radius: 0.7rem;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover {
		background: var(--veil);
	}
	summary svg {
		flex: none;
		width: 1.1rem;
		stroke-width: 2;
	}
	.about > div {
		position: absolute;
		z-index: 30;
		top: 100%;
		left: 0;
		width: min(26rem, calc(100vw - 1.5rem));
		max-height: calc(100dvh - 6rem);
		overflow: auto;
		padding: 0.9rem 1rem;
		border-radius: 1rem;
		background: var(--paper);
		box-shadow: 0 0.4rem 1.2rem var(--shadow);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li a {
		min-height: 2.5rem;
		padding: 0.45rem 0.7rem;
		border-radius: 0.7rem;
		color: var(--ink);
		background: var(--button);
		text-decoration: none;
	}
	li a[aria-current] {
		color: var(--on-dark);
		background: var(--ink);
	}
	@media (max-width: 45rem) {
		.book-head {
			flex-wrap: wrap;
			gap: 0.5rem;
		}
		h1 {
			font-size: 1.35rem;
		}
		.about {
			position: static;
			margin-left: auto;
			font-size: 0.7rem;
		}
		.about > div {
			top: 3.5rem;
			left: 0.75rem;
		}
	}
</style>
