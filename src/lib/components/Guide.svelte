<script lang="ts">
	import { GUIDE_PLACES } from '../contracts/articles.ts';
	import { viewById } from '../contracts/views.ts';
	import { filterQuery, NO_FILTER } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, mapQuery, OPENINGS, questQuery } from '../quest-address.ts';
	import { SONGS } from '../search-address.ts';
	import type { GuideContent } from '../server/editorial/guide.ts';
	import ArticleBlock from './ArticleBlock.svelte';
	import ArticleState from './ArticleState.svelte';
	import FirstSteps from './FirstSteps.svelte';

	/** The beginner guide: all places with their summaries, or one of them. `here`: its address without a choice. */
	let { content, here, language, page }: { content: GuideContent; here: string; language: 'ja' | 'en'; page: PageContext } = $props();
	const m = $derived(page.m.articles);
	const at = $derived(content.place === null ? -1 : GUIDE_PLACES.indexOf(content.place));
	const beside = $derived(
		at < 0
			? []
			: [
					{ words: m.before, place: GUIDE_PLACES[at - 1] },
					{ words: m.after, place: GUIDE_PLACES[at + 1] }
				]
	);
	/** What has no article yet is only named, once and together. */
	const written = $derived(content.places.filter((p) => p.articles.length > 0));
	const open = $derived(content.places.filter((p) => p.articles.length === 0));
	/** Ways in for somebody who looks for one thing. */
	const TOPICS = ['G13', 'G02', 'I01V', 'G07', 'G06', 'G05'] as const;
	/** Lists that are narrowed already. What stands in them is from the game files, and their order is none of the game. */
	const quests = $derived(`/${page.locale}/${viewById('G02').path}`);
	const inputs = $derived(page.m.guidance.input);
	const narrowed = $derived([
		{ href: quests + OPENINGS, words: page.m.openings.find },
		{ href: `/${page.locale}/${viewById('I01V').path}${SONGS}`, words: page.m.songs.find },
		{ href: quests + questQuery({ ...ALL_QUESTS, kind: 'campaign' }), words: m.ways.main },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'completion' }), words: m.ways.completion },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'recipe' }), words: `${m.ways.recipe} (${page.m.systems.mark.candidate})` },
		{ href: quests + mapQuery(null), words: m.ways.map },
		...(['keyboard', 'gamepad', 'touch'] as const).map((input) => ({
			href: `/${page.locale}/${viewById('G13').path}${filterQuery('tutorials', { ...NO_FILTER, marks: [`input:${input}`] })}`,
			words: m.ways.controls(inputs[input])
		}))
	]);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#if content.sample}<p class="note">{m.sample}</p>{/if}
{#if content.place === null}
	{#if content.path}<FirstSteps path={content.path} {here} {page} />{/if}
	{#if written.length > 0}
		<h2 id="places">{m.choose}</h2>
		<p class="note">{m.chooseNote}</p>
	<ol class="results" aria-labelledby="places">
		{#each written as { place, articles } (place)}
			<li>
				<p class="links"><a href="{here}?place={place}">{m.places[place]}</a></p>
				{#each articles as article (article.id)}
					<p class="part" lang={article.lang}>{article.title}</p>
					<ArticleBlock block={article.summary} lang={article.lang} {page} />
				{/each}
			</li>
		{/each}
	</ol>
	{/if}
	{#if open.length > 0}<p class="unknown">{written.length > 0 ? m.noneAbout(open.map((p) => m.places[p.place]).join(page.m.search.between)) : m.none}</p>{/if}
	<details open={content.path === null}>
	<summary>{page.m.firstSteps.more}</summary>
	<h2 id="topics">{m.topics}</h2>
	<nav aria-labelledby="topics">
		<ul>
			{#each TOPICS as id (id)}
				<li><a href="/{page.locale}/{viewById(id).path}">{viewById(id).title[language]}</a></li>
			{/each}
		</ul>
	</nav>
	<h2 id="ways">{m.ways.title}</h2>
	<p class="note">{m.ways.note}</p>
	<nav aria-labelledby="ways">
		<ul>
			{#each narrowed as { href, words } (href)}<li><a {href}>{words}</a></li>{/each}
		</ul>
	</nav>
	</details>
{:else}
	<h2>{m.places[content.place]}</h2>
	{#each content.places[0]!.articles as article (article.id)}
		<h3 id={article.id} lang={article.lang}>{article.title}</h3>
		<ArticleState {article} {page} />
		<ArticleBlock block={article.summary} lang={article.lang} {page} />
		{#each article.sections ?? [] as section (section.id)}
			<h4 id={section.id} lang={article.lang}>{section.title}</h4>
			{#each section.blocks as block (block.id)}<ArticleBlock {block} lang={article.lang} {page} />{/each}
		{/each}
	{:else}
		<p class="unknown">{m.none}</p>
	{/each}
	<nav aria-label={m.around}>
		<ul>
			{#each beside as { words, place } (words)}
				{#if place}<li><a href="{here}?place={place}">{words}: {m.places[place]}</a></li>{/if}
			{/each}
			<li><a href={here}>{m.all}</a></li>
		</ul>
	</nav>
{/if}
