<script lang="ts">
	import type { WorldTopic } from '../contracts/articles.ts';
	import { dialoguePath } from '../contracts/links.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { WorldContent } from '../server/editorial/world.ts';
	import ArticleBlock from './ArticleBlock.svelte';
	import ArticleState from './ArticleState.svelte';
	import ShownIn from './ShownIn.svelte';
	import Residents from './Residents.svelte';
	import StoryChapters from './StoryChapters.svelte';
	import WordText from './WordText.svelte';

	/** The world and the story: all articles with their summaries and who lives there, one article as far as the reader wants to go, or one story. */
	let { content, dialogues, here, language, page }: { content: WorldContent; /** Quests of the article that have a dialogue. */ dialogues: string[]; here: string; language: 'ja' | 'en'; page: PageContext } = $props();
	const m = $derived(page.m.articles);
	const article = $derived(content.article);
	const told = $derived(
		dialogues.flatMap((id) => {
			const word = page.wordOf({ type: 'quest', id });
			return word ? [{ id, word }] : [];
		})
	);
	const own = $derived(`${here}?article=${article?.id}`);
	/** Where the facts about a topic are. */
	const FACTS: Partial<Record<WorldTopic, 'G05' | 'G11'>> = { people: 'G05', places: 'G11' };
	const topics = $derived(
		content.article === null && content.story === null ? content.topics.map((t) => ({ ...t, facts: FACTS[t.topic] ? viewById(FACTS[t.topic]!) : null })) : []
	);
	const facts = $derived(topics.flatMap((t) => t.facts ?? []));
	/** What has no article yet is only named, once and together. */
	const written = $derived(topics.filter((t) => t.articles.length > 0));
	const open = $derived(topics.filter((t) => t.articles.length === 0));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#if content.sample}<p class="note">{m.sample}</p>{/if}
{#if content.article === null && content.story === null}
	{#each written as { topic, articles } (topic)}
		{#each articles as article (article.id)}
			<h2 lang={article.lang}><a href="{here}?article={article.id}">{article.title}</a></h2>
			<ArticleBlock block={article.summary} lang={article.lang} {page} />
		{/each}
	{/each}
	<Residents stories={content.stories} {here} {page} />
	<h2 id="facts">{page.m.stories.facts}</h2>
	<ul class="links">{#each facts as { path, title } (path)}<li><a href="/{page.locale}/{path}">{title[language]}</a></li>{/each}</ul>
	{#if written.length > 0}<p class="note">{m.worldNote}</p>{/if}
	{#if open.length > 0}<p class="note">{written.length > 0 ? m.noneAbout(open.map((t) => m.topic[t.topic]).join(page.m.search.between)) : m.none}</p>{/if}
{:else if content.article === null}
	<StoryChapters story={content.story!} {here} {page} />
{:else if article}
	<p class="note">{m.worldNote}</p>
	<h2 id={article.id} lang={article.lang}>{article.title}</h2>
	<ArticleState {article} {page} />
	<ArticleBlock block={article.summary} lang={article.lang} {page} />
	<!-- Before anything of the story. -->
	{#if content.steps.length > 0}
		<h3 id="how-far">{m.howFar}</h3>
		<nav aria-labelledby="how-far">
			<ul>
				<li><a href={own} aria-current={content.step === null ? 'page' : undefined}>{m.noSpoilers}</a></li>
				{#each content.steps as { id, title } (id)}
					<li><a href="{own}&step={id}" aria-current={content.step === id ? 'page' : undefined} lang={article.lang}>{title}</a></li>
				{/each}
			</ul>
		</nav>
		<p class="note">{m.howFarNote}</p>
	{/if}
	{#each article.sections ?? [] as section (section.id)}
		<h3 id={section.id} lang={article.lang}>{section.title}</h3>
		{#each section.blocks as block (block.id)}<ArticleBlock {block} lang={article.lang} {page} />{/each}
	{/each}
	{#if told.length > 0}
		<h3>{page.m.dialogue.inArticle}</h3>
		<p class="note">{page.m.dialogue.spoiler}</p>
		<ul class="links">
			{#each told as { id, word } (id)}
				<li><a href={dialoguePath(id, page.locale)}>{page.m.dialogue.title}: <WordText {word} {page} /></a><ShownIn languages={[word.fallback]} {page} /></li>
			{/each}
		</ul>
	{/if}
	<p class="links"><a href={here}>{m.allArticles}</a></p>
{/if}
