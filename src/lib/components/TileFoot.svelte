<script lang="ts">
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Tile } from '../server/read-model/tiles.ts';
	import Digits from './Digits.svelte';

	/** What a thing costs and how rare it is, in one short line below its name. Nothing where nothing is known. */
	let { tile, small, all = false, page }: { tile: Tile; small: Record<string, Picture>; /** All that is asked for, where there is room; otherwise the first, and a sign that there is more. */ all?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const costs = $derived((tile.price?.costs ?? []).map(({ target, amount }) => ({ amount, word: page.spokenOf(target.ref) ?? m.unknown, picture: small[target.ref.id] })));
	/** With two grades none of them can be drawn. */
	const grade = $derived(tile.rarity.length === 1 ? tile.rarity[0]! : null);
	const word = $derived(grade && page.labelOf(grade.label));
	const pieces = $derived(tile.price?.quantity.state === 'given' && tile.price.quantity.value !== 1 ? quantityText(tile.price.quantity, m) : '');
</script>

{#if costs.length > 0 || grade?.step}
	<p class="tile-foot">
		{#if grade?.step}<span data-rarity={grade.step}><span aria-hidden="true">{'★'.repeat(grade.step)}</span>{#if word && 'text' in word}<span class="raw">{word.text}</span>{/if}</span>{/if}
		{#if costs[0]}
			<span class="price" title={costs.map((c) => `${c.word} ${c.amount}`).join(' + ')}>
				<span class="raw">{costs.map((c) => `${c.word} ${c.amount}`).join(' + ')}</span>
				<span aria-hidden="true">{#each all ? costs : costs.slice(0, 1) as cost, i (i)}{i > 0 ? ' ' : ''}<span class={cost.picture && 'cost'}>{i > 0 ? '+ ' : ''}{#if cost.picture}<img class="coin" src={cost.picture.path} width={cost.picture.width} height={cost.picture.height} alt="" loading="lazy" />{:else}{cost.word}{/if} <b><Digits text={String(cost.amount)} {page} /></b>{costs.length > 1 && !all ? ' +' : ''}</span>{/each}</span>
				{#if pieces}<Digits text={pieces} {page} />{/if}
			</span>
		{/if}
	</p>
{/if}

<!-- For all: the lists that the script makes have it too. -->
<style>
	:global {
		.tile-foot {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: center;
			gap: 0 0.35rem;
			margin: 0;
			font-size: 0.75rem;
			line-height: 1.4;
			color: var(--ink);
		}
		.tile-foot [data-rarity] {
			padding-inline: 0.3rem;
			border-radius: 0.6rem;
			letter-spacing: -0.05em;
			background: var(--rarity, none);
		}
		/* A currency and its number are one. The next one begins with its plus. */
		.tile-foot .cost {
			white-space: nowrap;
		}
		/* The rule for the pictures of the things themselves is wider. */
		.tile-foot .coin.coin {
			display: inline-block;
			width: 1.1rem;
			height: 1.1rem;
			vertical-align: -0.2rem;
		}
	}
</style>
