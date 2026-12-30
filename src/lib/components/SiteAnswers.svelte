<script lang="ts">
	import type { Locale } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { SiteAnswers } from '../server/site-answers.ts';
	import type { HostedId } from '../waystation/places.ts';
	import PlaceIcon from './PlaceIcon.svelte';

	/** What this site says about the typed words. The best one is said at once; `brief`: there are things of that name too, so these are only named; `row`: beside each other, so that the things stay in sight. */
	let { site, brief = false, row = false, page }: { site: SiteAnswers; brief?: boolean; row?: boolean; page: PageContext } = $props();
	/** Whose place it is. */
	const signOf = (href: string): HostedId => (href.includes('/community/') ? 'questions' : href.includes('/guide/world') ? 'world' : href.includes('/items/studio') ? 'fashion' : href.includes('/items') ? 'items' : 'start');
	const wordsOf = (says: NonNullable<SiteAnswers['answers'][number]['says']>): { text: string; lang?: Locale | undefined }[] =>
		typeof says === 'string' ? [{ text: says }] : says.map((p) => {
			const word = typeof p === 'string' || p.target.state !== 'resolved' ? null : page.wordOf(p.target.ref);
			return typeof p === 'string' ? { text: p } : { text: word?.text ?? page.m.unknown, lang: word?.ours ? undefined : (word?.fallback ?? page.locale) };
		});
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the server makes the path -->
<ul class={['ways', { row }]} data-site-answers>
	{#each site.answers as { href, title, lang, says }, i (href)}
		<li class={{ best: i === 0 && says && !brief }}>
			<PlaceIcon id={signOf(href)} />
			<div>
				<a {href} {lang}>{title}</a>
				{#if i === 0 && says && !brief}<p {lang}>{#each wordsOf(says) as { text, lang }, j (j)}{#if lang}<span {lang}>{text}</span>{:else}{text}{/if}{/each}</p>{/if}
			</div>
		</li>
	{/each}
</ul>

<style>
	.ways {
		display: grid;
		gap: 0.4rem;
		margin: 0.5rem 0;
		padding: 0;
		list-style-type: '';
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		margin: 0.35rem 0 0.2rem;
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr);
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		margin: 0;
		padding: 0.1rem 1rem;
		border: 0;
		border-radius: 1.4rem;
		background: var(--button);
	}
	li:hover {
		background: var(--chosen);
	}
	.best {
		align-items: start;
		padding: 0.75rem 1rem 1rem;
		border-radius: 1.6rem;
		background: var(--stage);
	}
	li > :global(svg) {
		width: 2rem;
		height: 2rem;
	}
	a {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 700;
		line-height: 1.3;
		text-decoration: none;
		color: var(--ink);
	}
	.best a {
		min-height: 2rem;
		font-size: 1.125rem;
	}
	/* The whole field leads there. */
	a::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	p {
		margin: 0.2rem 0 0;
		line-height: 1.6;
	}
</style>
