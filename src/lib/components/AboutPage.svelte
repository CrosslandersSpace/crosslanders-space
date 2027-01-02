<script lang="ts">
	import type { Snippet } from 'svelte';
	import { aside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';

	/** What the parts above have put aside: where it all is from, and what is not known. The last part of a screen. `bare`: its tab is its fold. `mark`: a small round sign, and what it opens lies over the talk around it. `children`: more of the same kind, at the end. */
	let { bare = false, mark = false, page, children }: { bare?: boolean; mark?: boolean; page: Pick<PageContext, 'm'>; children?: Snippet } = $props();
	const m = $derived(page.m.about);
	const said = aside()?.all ?? [];
	/** Two parts can put the same aside, one of them with its title in the words. */
	const isTwice = (words: string, title: string) => said.some((d) => d.words === `${title}: ${words}`);
	const doubts = said.flatMap((d) => {
		const about = d.about.filter((title) => !isTwice(d.words, title));
		return about.length > 0 || d.about.length === 0 ? [{ ...d, about }] : [];
	});
	const groups = [...Map.groupBy(doubts, (d) => d.about.join('\n')).values()].map((all) => ({ about: all[0]!.about, all })).sort((a, b) => Number(a.about.length > 0) - Number(b.about.length > 0));
</script>

{#snippet lines()}
	{#each groups as { about, all }, i (i)}
		{#if about.length > 0}<p class="part">{about.join(page.m.search.between)}</p>{/if}
		{#each all as { words } (words)}<p class="note">{words}</p>{/each}
	{/each}
{/snippet}
{#if groups.length > 0 || children}
	{#if bare}
		<section data-about><h2>{m.title}</h2>{@render lines()}{@render children?.()}</section>
	{:else if mark}
		<details class="mark" data-about>
			<summary aria-label={m.title} title={m.title}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="1.9" /><path d="M10.200 10h3.600v9h-3.600z" /></svg></summary>
			<div class="sheet">{@render lines()}{@render children?.()}</div>
		</details>
	{:else}
		<details class="about" data-about><summary>{m.title}</summary>{@render lines()}{@render children?.()}</details>
	{/if}
{/if}

<style>
	h2 {
		font-size: 1.05rem;
	}
	.note {
		white-space: pre-line;
	}
	.about {
		border-block-start: 1px solid var(--line);
		font-size: 0.875rem;
		/* A link in it is as high as its line. */
		line-height: 1.75;
	}
	.about :global(a),
	.sheet :global(a) {
		padding-block: 0.35rem;
	}
	.mark summary {
		display: grid;
		place-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		list-style: none;
		cursor: pointer;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	.mark summary::-webkit-details-marker {
		display: none;
	}
	.mark summary:hover,
	.mark[open] summary {
		background: var(--chosen);
	}
	.mark svg {
		width: 1.6rem;
		fill: currentColor;
	}
	/* Above the row in which the sign stands, so that the same press closes it. */
	.sheet {
		position: absolute;
		z-index: 1;
		inset: auto 0 3.75rem;
		max-height: min(24rem, 100svh - var(--above) - var(--place-top) - 6rem);
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 0.9rem 1.4rem;
		border-radius: 1.6rem;
		font-size: 0.875rem;
		line-height: 1.75;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* High enough for a finger, also in a line. */
	.sheet :global(a) {
		padding-block: 0.3rem;
	}
	@media (max-height: 26rem) {
		.sheet {
			position: static;
			max-height: none;
		}
	}
	@media print {
		.sheet {
			position: static;
			max-height: none;
		}
	}
</style>
