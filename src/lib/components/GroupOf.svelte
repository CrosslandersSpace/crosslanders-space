<script lang="ts">
	import type { Slot, Target } from '../contracts/web.ts';
	import { conditionWords, slotText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import CardBar from './CardBar.svelte';
	import Digits from './Digits.svelte';
	import Mention from './Mention.svelte';

	/** Something of a group, of which any will do: what the group is and how many, and pressed the things that belong to it. The script shows them in the small card. */
	let { slot, small, amount = '', page }: { slot: Exclude<Slot, { kind: 'target' }>; small: Record<string, Picture>; amount?: string; page: PageContext } = $props();
	/** Enough to see what is meant. The rest stands among the details of the page. */
	const FEW = 24;
	const words = $derived(conditionWords(slot, page) ?? slotText(slot, page.m));
	const things = $derived((slot.kind === 'choice' ? slot.items : slot.matches) ?? []);
	/** Of a single thing nothing is to be chosen. */
	const only = $derived(things.length === 1 && things[0]!.state === 'resolved' && (slot.kind !== 'choice' || slot.options === 1) ? things[0]! : null);
	const pictureOf = (t: Target) => (t.state === 'resolved' && t.ref.type === 'item' ? small[t.ref.id] : undefined);
	/** Several beside each other, so that none looks like the only one. */
	const pictures = $derived(things.flatMap((t) => pictureOf(t) ?? []).slice(0, 3));
</script>

{#snippet face()}
	{#each pictures as p, i (i)}<img src={p.path} width={p.width} height={p.height} alt="" />{/each}
	<span class="words">{words}</span>{#if amount}<b><Digits text={amount} {page} /></b>{/if}
{/snippet}

{#if only}<Mention target={only} picture={pictureOf(only)} {amount} {page} />
{:else if things.length > 0}
	<details>
		<summary data-group>{@render face()}</summary>
		<div class="members" data-card>
			<CardBar {page}>{page.m.screen.anyOf(words)}</CardBar>
			{#each things.slice(0, FEW) as target, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}
			{#if things.length > FEW}<p>{page.m.more(things.length - FEW)}</p>{/if}
		</div>
	</details>
{:else}<span class="face">{@render face()}</span>{/if}

<style>
	details {
		position: relative;
	}
	summary,
	.face {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
		list-style: none;
	}
	summary {
		padding-inline: 0.6rem;
		border-radius: 1.4rem;
		background: var(--button);
		cursor: pointer;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover,
	details[open] > summary {
		background: var(--chosen);
	}
	img {
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
	}
	img + img {
		margin-inline-start: -1.2rem;
	}
	.members {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.6rem;
		margin-block: 0.25rem 0.5rem;
		padding: 0.25rem 0.75rem;
		border-radius: 1rem;
		background: var(--button);
	}
	.members p {
		width: 100%;
		margin: 0.25rem 0 0;
		font-size: 0.8125rem;
	}
</style>
