<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/** Things as tiles of the size that the list of items has. Without a picture the name fills the tile. */
	let { things, small, page }: { things: Target[]; small: Record<string, Picture>; page: PageContext } = $props();
	const named = $derived(things.flatMap((t) => (t.state === 'resolved' && page.wordOf(t.ref) ? [{ id: t.ref.id, word: page.wordOf(t.ref)!, href: page.pathOf(t.ref), picture: small[t.ref.id] }] : [])));
</script>

<ul class="results" data-look="tiles">
	{#each named as { id, word, href, picture } (id)}
		<li class={{ bare: !picture }}>
			{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
			<a {href} data-mention="/{page.locale}/card/{id}"><span><WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} /></span></a>
		</li>
	{/each}
</ul>

<style>
	ul {
		padding: 0;
		list-style-type: '';
	}
	.bare > a {
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 1;
		padding: 0.3rem;
		border-radius: 0.9rem;
		background: var(--button);
	}
</style>
