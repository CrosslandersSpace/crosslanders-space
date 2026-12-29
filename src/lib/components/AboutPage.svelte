<script lang="ts">
	import type { Snippet } from 'svelte';
	import { aside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';

	/** What the parts above have put aside: where it all is from, and what is not known. The last part of a screen. `bare`: its tab is its fold. `children`: more of the same kind, at the end. */
	let { bare = false, page, children }: { bare?: boolean; page: Pick<PageContext, 'm'>; children?: Snippet } = $props();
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
	}
</style>
