<script lang="ts">
	import type { Slot, Target } from '../contracts/web.ts';
	import { conditionWords, groupWords, slotText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import CardBar from './CardBar.svelte';
	import Digits from './Digits.svelte';
	import Mention from './Mention.svelte';
	import Tags from './Tags.svelte';

	/** Something of a group, of which any will do: what the group is and how many, and pressed the things that belong to it. The script shows them in the small card. `named`: the words are in sight, beside a picture of one of them. */
	let { slot, small, amount = '', named = false, page }: { slot: Exclude<Slot, { kind: 'target' }>; small: Record<string, Picture>; amount?: string; named?: boolean; page: PageContext } = $props();
	/** Enough to see what is meant. The rest stands among the details of the page. */
	const FEW = 24;
	const words = $derived(named ? groupWords(slot, page) : (conditionWords(slot, page) ?? slotText(slot, page.m)));
	const things = $derived((slot.kind === 'choice' ? slot.items : slot.matches) ?? []);
	/** Of a single thing nothing is to be chosen. */
	const only = $derived(things.length === 1 && things[0]!.state === 'resolved' && (slot.kind !== 'choice' || slot.options === 1) ? things[0]! : null);
	const pictureOf = (t: Target) => (t.state === 'resolved' && t.ref.type === 'item' ? small[t.ref.id] : undefined);
	/** Several beside each other, so that none looks like the only one. */
	const pictures = $derived(things.flatMap((t) => pictureOf(t) ?? []).slice(0, named ? 1 : 3));
	/** One picture of several things would look like the only one, so the words stay beside it. */
	const speaks = $derived(named || pictures.length === 0 || (pictures.length === 1 && things.length > 1));
</script>

{#snippet face()}
	{#each pictures as p, i (i)}<img src={p.path} width={p.width} height={p.height} alt="" />{/each}
	<span class={['words', { quiet: !speaks }]} data-bubble={speaks ? undefined : ''}>{words}</span> {#if amount}<b><Digits text={amount} {page} /></b>{/if}
{/snippet}

{#if only}<Mention target={only} picture={pictureOf(only)} {amount} {page} />
{:else if things.length > 0}
	<details>
		<summary data-group>{@render face()}</summary>
		<div class="members" data-card>
			<CardBar {page}>{page.m.screen.anyOf(words)}</CardBar>
			{#if named && slot.kind === 'condition' && slot.tags?.some((t) => t.role === 'no' || t.state !== 'resolved')}<p><Tags tags={slot.tags} {page} /></p>{/if}
			{#each things.slice(0, FEW) as target, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}
			{#if things.length > FEW}<p>{page.m.more(things.length - FEW)}</p>{/if}
		</div>
	</details>
{:else}<span class="face">{@render face()}</span>{/if}

<style>
	summary,
	.face {
		position: relative;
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
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
	}
	/* Read out always, seen on hover and focus. */
	.quiet {
		position: absolute;
		z-index: 3;
		inset: auto auto calc(100% + 0.15rem) 0;
		width: max-content;
		max-width: 14rem;
		padding: 0.25rem 0.7rem;
		border-radius: 0.9rem;
		font-size: 0.8125rem;
		line-height: 1.35;
		color: var(--on-dark);
		background: var(--ink);
		pointer-events: none;
	}
	:not(:hover, :focus-visible) > .quiet {
		/* As in `Mention`. */
		inset: 0;
		margin: 0 !important;
		width: auto;
		overflow: hidden;
		clip-path: inset(50%);
	}
	b {
		white-space: nowrap;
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
