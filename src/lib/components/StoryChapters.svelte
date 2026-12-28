<script lang="ts">
	import { dialoguePath } from '../contracts/links.ts';
	import type { PageContext } from '../page-context.ts';
	import type { StoryPart } from '../server/editorial/stories.ts';
	import TargetLink from './TargetLink.svelte';

	/** The quests of a part of a story, after the reader has chosen it: their titles tell what happens. */
	let { part, page }: { part: StoryPart; page: PageContext } = $props();
	const m = $derived(page.m.stories);
</script>

<svelte:element this={part.from === 'open' ? 'ul' : 'ol'} class="chapters">
	{#each part.chapters as { ref, level, told } (ref.id)}
		<li>
			<span><TargetLink target={{ state: 'resolved', ref }} {page} />{#if level !== null}<small>{` ${page.m.level} ${level}`}</small>{/if}</span>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by dialoguePath -->
			{#if told}<a class="read" href={dialoguePath(ref.id, page.locale)}>{m.dialogue}</a>{/if}
		</li>
	{/each}
</svelte:element>

<style>
	.chapters {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: 0 1.5rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		min-height: 3.1rem;
		margin: 0;
		border-block-end: 1px solid var(--line);
	}
	span {
		font-weight: 700;
	}
	small {
		font-weight: 400;
		color: var(--ink-quiet);
	}
	.read {
		flex: none;
		display: grid;
		place-items: center;
		min-height: 2.75rem;
		padding: 0 1rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
</style>
