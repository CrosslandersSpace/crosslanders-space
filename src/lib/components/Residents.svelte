<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { Stories, Teller } from '../server/editorial/stories.ts';
	import WordText from './WordText.svelte';

	/** The way to every story, by the faces of those who tell them. No title of a quest is here. `here`: the address of the page. */
	let { stories, here, page }: { stories: Stories; here: string; page: PageContext } = $props();
	const m = $derived(page.m.stories);
	const byName = (a: Teller, b: Teller) =>
		Number(!a.portrait) - Number(!b.portrait) || (page.nameOf(a.ref) ?? '').localeCompare(page.nameOf(b.ref) ?? '', page.locale);
	const named = $derived(stories.tellers.filter((t) => page.wordOf(t.ref)).sort(byName));
	/** Somebody whom the game introduces lives here, spirit or not. */
	const isResident = ({ ref, nature, portrait }: Teller) => nature !== 'spirit' || portrait !== null || page.textOf(ref, 'bio') !== null;
	const residents = $derived(named.filter(isResident));
	const spirits = $derived(named.filter((t) => !isResident(t)));
</script>

{#snippet face({ ref, portrait }: Teller)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
	<a href="{here}?story={ref.id}">
		{#if portrait}<img src={portrait.path} width={portrait.width} height={portrait.height} alt="" loading="lazy" />{/if}
		<span><WordText word={page.wordOf(ref)!} {page} /></span>
	</a>
{/snippet}

{#if stories.main > 0}
	<h2 id="main-story">{m.main}</h2>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
	<p class="links"><a href="{here}?story=main">{m.mainLine(stories.main)}</a></p>
{/if}
{#if residents.length > 0}
	<h2 id="residents">{m.residents}</h2>
	<p class="note">{m.residentsLine}</p>
	<ul class="faces">{#each residents as teller (teller.ref.id)}<li>{@render face(teller)}</li>{/each}</ul>
{/if}
{#if spirits.length > 0}
	<details>
		<summary>{m.spirits(spirits.length)}</summary>
		<ul class="faces">{#each spirits as teller (teller.ref.id)}<li>{@render face(teller)}</li>{/each}</ul>
	</details>
{/if}

<style>
	.faces {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
		gap: 0.75rem;
		padding: 0;
		margin: 0.5rem 0;
		list-style-type: '';
	}
	a {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		height: 100%;
		min-height: 2.75rem;
		border-radius: 0.75rem;
		overflow: hidden;
		background: var(--button);
		text-decoration: none;
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		/* Drawn to the upper edge: some are cut off there. */
		aspect-ratio: 2;
		object-fit: cover;
		object-position: top;
	}
	span {
		padding: 0.6rem 0.5rem;
		background: var(--page);
		border: 1px solid var(--line);
		border-radius: 0 0 0.75rem 0.75rem;
		font-weight: 700;
		text-align: center;
	}
	span:first-child {
		border-radius: 0.75rem;
	}
</style>
