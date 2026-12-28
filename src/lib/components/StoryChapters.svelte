<script lang="ts">
	import { dialoguePath } from '../contracts/links.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, questQuery } from '../quest-address.ts';
	import type { Chapter, Story } from '../server/editorial/stories.ts';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** Somebody of the world with their story, or the main one. The quests are closed: their titles tell what happens. */
	let { story, here, page }: { story: Story; here: string; page: PageContext } = $props();
	const m = $derived(page.m.stories);
	const word = $derived(story.of ? page.wordOf(story.of) : null);
	const bio = $derived(story.of ? page.textOf(story.of, 'bio') : null);
	const record = $derived(story.of ? page.pathOf(story.of) : null);
</script>

{#snippet row({ ref, level, told }: Chapter)}
	<TargetLink target={{ state: 'resolved', ref }} {page} />{#if level !== null}{` (${page.m.level} ${level})`}{/if}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by dialoguePath -->
	{#if told}– <a href={dialoguePath(ref.id, page.locale)}>{m.dialogue}</a>{:else}<span class="note">– {m.none}</span>{/if}
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<p class="links"><a href={here}>{m.all}</a></p>
<h2 id="story">{#if story.of}{#if word}<WordText {word} {page} />{:else}{page.m.unknown}{/if}{:else}{m.main}{/if}</h2>
{#if story.portrait}<img src={story.portrait.path} width={story.portrait.width} height={story.portrait.height} alt="" />{/if}
{#if bio}<p lang={bio.fallback ?? page.locale}>{bio.text}</p>{/if}
{#if story.of}
	<ul class="links">
		{#if record}<li><a href={record}>{m.record}</a></li>{/if}
		<li><a href="/{page.locale}/{viewById('G02').path}{questQuery({ ...ALL_QUESTS, giver: story.of.id })}">{m.others}</a></li>
	</ul>
{/if}
{#if story.parts.length > 0}
	{#if story.of}<h3>{m.story}</h3>{/if}
	<p class="note">{m.closed}</p>
	{#each story.parts as { from, whose, chapters }, i (i)}
		<details>
			<summary>
				{#if story.of}{m.story}{:else}{[m.from[from], ...(whose ? [page.nameOf(whose.ref) ?? page.m.unknown] : [])].join(' ')}{/if}
				({chapters.length})
			</summary>
			<p class="note">{m[from]}</p>
			<svelte:element this={from === 'open' ? 'ul' : 'ol'}>
				{#each chapters as chapter (chapter.ref.id)}<li>{@render row(chapter)}</li>{/each}
			</svelte:element>
		</details>
	{/each}
{/if}

<style>
	img {
		display: block;
		height: auto;
		max-width: 100%;
		border-radius: 0.75rem;
		background: var(--button);
	}
</style>
