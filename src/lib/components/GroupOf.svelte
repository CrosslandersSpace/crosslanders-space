<script lang="ts">
	import type { Slot, Target } from '../contracts/web.ts';
	import { conditionWords, groupWords } from '../display.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures as ofPage } from '../pictured.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import CardBar from './CardBar.svelte';
	import Digits from './Digits.svelte';
	import Mention from './Mention.svelte';
	import Tags from './Tags.svelte';

	/**
	 * Something of a group, of which any will do: some of its things and how many, and pressed all that belong to it. The script shows them in the small card.
	 * `list`: the address of the group on this page. Only the `first` with it holds the things; the others open those.
	 * `rest`: so many more belong to it, and stand at this address. `small`: the pictures, if they are not those of the page.
	 */
	let { slot, small, amount = '', list, rest, page }: { slot: Exclude<Slot, { kind: 'target' }>; small?: Record<string, Picture>; amount?: string; list?: { id: string; first: boolean } | undefined; rest?: { count: number; href: string | null } | undefined; page: PageContext } = $props();
	/** More than any group has now (36 in 16.0.2). */
	const FEW = 40;
	const said = $derived(conditionWords(slot, page));
	const words = $derived(said ?? groupWords(slot, page));
	const every = $derived((slot.kind === 'choice' ? slot.items : slot.matches) ?? []);
	/** What has no name is counted at the end of the screen, as in `Matches`. */
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const missing = every.filter((t) => t.state !== 'resolved').length;
	// svelte-ignore state_referenced_locally
	const aside = missing > 0 && missing < every.length && putAside(page.m.namelessLabels(missing, true));
	const things = $derived(aside ? every.filter((t) => t.state === 'resolved') : every);
	/** Of a single thing nothing is to be chosen. */
	const only = $derived(every.length === 1 && !rest && things[0]!.state === 'resolved' && (slot.kind !== 'choice' || slot.options === 1) ? things[0]! : null);
	const pictureHere = ofPage();
	const pictureOf = (t: Target) => (!small ? pictureHere(t) : t.state === 'resolved' && t.ref.type === 'item' ? small[t.ref.id] : undefined);
	/** Several beside each other, so that none looks like the only one. */
	const pictures = $derived(things.flatMap((t) => pictureOf(t) ?? []).slice(0, 4));
	/** One picture of several things would look like the only one, so the words stay beside it. */
	const speaks = $derived(pictures.length === 0 || (pictures.length === 1 && things.length > 1));
</script>

{#snippet face()}
	{#each pictures as p, i (i)}<img src={p.path} width={p.width} height={p.height} alt="" />{/each}
	<span class={['words', { quiet: !speaks }]} data-bubble={speaks ? undefined : ''}>{words}</span> {#if amount}<b><Digits text={amount} {page} /></b>{/if}
{/snippet}

{#if only}<Mention target={only} picture={pictureOf(only)} {amount} {page} />
{:else if things.length > 0 && list && !list.first}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an address on this page -->
	<a class="same" href="#{list.id}" data-group>{@render face()}</a>
{:else if things.length > 0}
	<details id={list?.id}>
		<summary data-group>{@render face()}</summary>
		<div class="members" data-card>
			<CardBar {page}>{page.m.screen.anyOf(words)}</CardBar>
			<!-- What has several parts is said where one looks for it, not beside each picture. -->
			{#if !said && slot.kind === 'condition' && slot.tags?.length}<div class="parts"><Tags tags={slot.tags} {page} /></div>{/if}
			{#each things.slice(0, FEW) as target, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}
			{#if things.length > FEW}<p>{page.m.more(things.length - FEW)}</p>{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
			{#if rest}<p>{#if rest.href}<a href={rest.href}>{page.m.more(rest.count)}</a>{:else}{page.m.more(rest.count)}{/if}</p>{/if}
		</div>
	</details>
{:else}<span class="face">{@render face()}</span>{/if}

<style>
	summary,
	.same,
	.face {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
		list-style: none;
	}
	summary,
	.same {
		padding-inline: 0.6rem;
		border-radius: 1.4rem;
		background: var(--button);
		cursor: pointer;
	}
	/* A card has the colour of a button itself. */
	:global(.card) summary,
	:global(.card) .same {
		background: var(--paper);
	}
	.same {
		text-decoration: none;
		color: var(--ink);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover,
	.same:hover,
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
	.parts {
		width: 100%;
		font-size: 0.8125rem;
	}
	.members p {
		width: 100%;
		margin: 0.25rem 0 0;
		font-size: 0.8125rem;
	}
</style>
