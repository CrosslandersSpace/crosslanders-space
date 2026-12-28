<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { QuestionsContent } from '../server/editorial/questions.ts';
	import ArticleBlock from './ArticleBlock.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The answers of this site, and the place of the players, which is not open. Each says whose words it has. */
	let { content, page }: { content: QuestionsContent; page: PageContext } = $props();
	const m = $derived(page.m.questions);
	const state = $derived(page.m.articles.translation);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- addresses on this page -->
<p class="lead">{m.lead}</p>
{#if content.topics.length > 1}
	<nav aria-label={m.topics}>
		<ul class="topics">
			{#each content.topics as { topic } (topic)}<li><a href="#topic-{topic}">{m.topic[topic]}</a></li>{/each}
			<li><a href="#players">{m.players}</a></li>
		</ul>
	</nav>
{/if}
<section class="ours" aria-labelledby="ours">
	<h2 id="ours">
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3-1.5 6-1 8 1 2-2 5-2.5 8-1v14c-3-1.5-6-1-8 1-2-2-5-2.5-8-1z M12 6v14" /></svg>
		{m.ours}
	</h2>
	{#if content.sample}<p class="note">{page.m.articles.sample}</p>{/if}
	{#each content.topics as { topic, questions } (topic)}
		<h3 id="topic-{topic}">{m.topic[topic]}</h3>
		{#each questions as q (q.id)}
			<div class="question" id={q.id}>
				<h4 lang={q.lang}>{q.title}</h4>
				<ArticleBlock block={q.summary} lang={q.lang} {page} />
				{#each q.sections ?? [] as section (section.id)}
					<h5 lang={q.lang}>{section.title}</h5>
					{#each section.blocks as block (block.id)}<ArticleBlock {block} lang={q.lang} {page} />{/each}
				{/each}
				<details class="source">
					<summary>{m.source} ({q.sources.length})</summary>
					<ul>{#each q.sources as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}</ul>
				</details>
				{#if q.translation === 'outdated' || q.translation === 'missing'}<p class="note">{state[q.translation](LOCALE_NAMES[q.lang])}</p>{/if}
			</div>
		{/each}
	{:else}
		<p class="unknown">{m.none}</p>
	{/each}
	<p class="note">{m.oursNote}</p>
</section>
<section class="players" aria-labelledby="players">
	<h2 id="players">
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h11v8H9l-3 3v-3H4z M18 9h2v8h-2v3l-3-3h-4" /></svg>
		{m.players}
	</h2>
	<p><strong>{m.playersClosed}</strong></p>
	<p>{m.playersWhy}</p>
	<p>{m.playersApart}</p>
</section>

<style>
	.lead {
		font-size: 1.15rem;
	}
	.topics {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		list-style: none;
		padding: 0;
	}
	.topics a {
		display: inline-block;
		min-width: 2.75rem;
		min-height: 2.75rem;
		line-height: 2.75rem;
	}
	h2 svg {
		width: 1.75rem;
		vertical-align: -0.35rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.75;
		stroke-linejoin: round;
	}
	.ours {
		border-inline-start: 0.3rem solid var(--link);
		padding-inline-start: 1rem;
	}
	.question {
		padding: 0.75rem 0;
		border-top: 1px solid var(--line);
	}
	.question h4 {
		font-size: 1.1rem;
		margin: 0;
	}
	.topics li {
		margin: 0;
	}
	summary {
		min-height: 2.75rem;
		line-height: 2.75rem;
		color: var(--quiet);
		cursor: pointer;
	}
	.players {
		margin-top: 2.5rem;
		border: 2px dashed var(--line);
		border-radius: 1rem;
		padding: 0.25rem 1rem;
	}
</style>
