<script lang="ts">
	import type { GiftXp } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Labels from './Labels.svelte';

	/** Numbers of the game files, side by side as they are. Nothing is worked out from them. */
	let { claim, page }: { claim: GiftXp; page: PageContext } = $props();
	const m = $derived(page.m.details);
	const value = $derived(claim.value);
	const percents = $derived([
		{ title: m.giftXpPercent.like, percent: value?.likePercent ?? null },
		{ title: m.giftXpPercent.dislike, percent: value?.dislikePercent ?? null }
	]);
</script>

<h2 id="part-gift-xp">{m.giftXp}</h2>
<ClaimState block {claim} {page} />
{#if value}
	<p class="note">{m.giftXpNote}</p>
	{#each [{ title: m.giftXpBase, rows: value.base }, { title: m.giftXpFavorite, rows: value.favorite }] as { title, rows } (title)}
		{#if rows.length > 0}
			<h3>{title}</h3>
			<ul>
				{#each rows as { label, xp }, i (i)}<li><Labels labels={[label]} {page} />: <Digits text={String(xp)} {page} /></li>{/each}
			</ul>
		{/if}
	{/each}
	<ul>
		{#each percents as { title, percent } (title)}
			<li>{title}: {#if percent === null}<span class="unknown">{page.m.unknown}</span>{:else}<Digits text={`${percent} %`} {page} />{/if}</li>
		{/each}
	</ul>
{/if}
