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
	/** By tag, with the numbers of both lists beside each other. */
	const rows = $derived.by(() => {
		const lists = [value?.base ?? [], value?.favorite ?? []];
		const labels = new Map(lists.flat().map(({ label }) => [JSON.stringify(label), label]));
		return [...labels].map(([key, label]) => ({ label, numbers: lists.map((l) => l.filter((r) => JSON.stringify(r.label) === key).map((r) => r.xp)) }));
	});
	const percents = $derived([
		{ title: m.giftXpPercent.like, percent: value?.likePercent ?? null },
		{ title: m.giftXpPercent.dislike, percent: value?.dislikePercent ?? null }
	]);
</script>

<h2 id="part-gift-xp">{m.giftXp}</h2>
<ClaimState block {claim} {page} />
{#if value}
	<p class="note">{m.giftXpNote}</p>
	{#if rows.length > 0}
		<table aria-labelledby="part-gift-xp">
			<thead><tr><th scope="col">{m.giftXpTag}</th><th scope="col">{m.giftXpBase}</th><th scope="col">{m.giftXpFavorite}</th></tr></thead>
			<tbody>
				{#each rows as { label, numbers }, i (i)}
					<tr>
						<th scope="row"><Labels labels={[label]} {page} /></th>
						{#each numbers as all, j (j)}
							<td>{#if all.length > 0}<Digits text={all.join(' / ')} {page} />{:else}<span class="unknown">{page.m.systems.mark.not_observed}</span>{/if}</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
	<ul>
		{#each percents as { title, percent } (title)}
			<li>{title}: {#if percent === null}<span class="unknown">{page.m.unknown}</span>{:else}<Digits text={`${percent} %`} {page} />{/if}</li>
		{/each}
	</ul>
{/if}
