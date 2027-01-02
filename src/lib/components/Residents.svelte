<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { Teller } from '../server/editorial/stories.ts';
	import WordText from './WordText.svelte';

	/** The way to every story, by the faces of those who tell them. No title of a quest is here. `here`: the address of the page. */
	let { tellers, here, page }: { tellers: Teller[]; here: string; page: PageContext } = $props();
</script>

<ul class="faces">
	{#each tellers as { ref, portrait } (ref.id)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
			<a href="{here}?story={ref.id}">
				{#if portrait}<img src={portrait.path} width={portrait.width} height={portrait.height} alt="" loading="lazy" />{:else}<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M24 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM13 24c0-5 4.500-8 11-8s11 3 11 8Z" /></svg>{/if}
				<span><WordText word={page.wordOf(ref)!} {page} /></span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.faces {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr));
		gap: 0.75rem;
		padding: 0;
		margin: 0;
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
	/* The sign for somebody without a picture. */
	svg {
		fill: var(--quiet);
	}
	img,
	svg {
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
</style>
