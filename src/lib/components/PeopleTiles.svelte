<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/** People as tiles: the face if there is one, and the name. */
	let { people, portraits, current = null, page }: { people: EntityRef[]; portraits: Record<string, Picture>; current?: string | null; page: PageContext } = $props();
	/** Without those whose name must not be shown. */
	const shown = $derived(people.flatMap((ref) => (page.wordOf(ref) ? [{ ref, word: page.wordOf(ref)!, portrait: portraits[ref.id] }] : [])));
</script>

<ul class="people">
	{#each shown as { ref, word, portrait } (ref.id)}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
		<li><a href={page.pathOf(ref)} aria-current={ref.id === current ? 'page' : undefined}>{#if portrait}<img src={portrait.path} width={portrait.width} height={portrait.height} alt="" loading="lazy" />{/if}<span><WordText {word} narrow {page} /><ShownIn languages={[word.fallback]} {page} /></span></a></li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 6.5rem), 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	a {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		height: 100%;
		min-height: 2.75rem;
		overflow: hidden;
		border-radius: 0.9rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	/* Not the colour of what is chosen: then two would look so. */
	a:hover {
		background: color-mix(in srgb, var(--ink) 12%, var(--button));
	}
	a[aria-current] {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1.6;
		object-fit: cover;
		object-position: top;
	}
	a > span {
		margin-block: auto;
		padding: 0.35rem 0.3rem;
		line-height: 1.25;
	}
</style>
