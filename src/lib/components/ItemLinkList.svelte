<script lang="ts">
	import { sameSureness } from '../claims.ts';
	import { LISTED_BY_CLIENT, linkSureness, NAMES_NOTHING, OWN_COLOUR, SOURCE_KINDS, USE_LINK_KINDS, type ItemLink, type LinkKind } from '../contracts/item-links.ts';
	import type { Claim } from '../contracts/systems.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { aside } from '../doubts.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Ways that no list of the page above has, by kind. The first ones are open, the rest is behind its number. */
	let { claims, page }: { claims: Claim<ItemLink[]>[]; page: PageContext } = $props();
	const m = $derived(page.m.itemLinks);
	const LIMIT = 10;
	type Row = { link: ItemLink; state: Pick<Claim<unknown>, 'state' | 'reasons'> };
	/** Numbers for conditions of which no part has a name: a line for each would only repeat that. */
	type Shown = Row & { nameless?: number[] };
	const joined = (own: Row[]): Shown[] => {
		const isNameless = ({ link }: Row) => link.entries !== undefined && !!link.tags?.length && link.tags.every((t) => t.state !== 'resolved');
		const lines = Map.groupBy(own, (r) => (isNameless(r) ? JSON.stringify([r.link.colours, r.state]) : r));
		return [...lines.values()].map((all) =>
			all.length === 1 ? all[0]! : { ...all[0]!, nameless: all.map((r) => r.link.entries!).sort((a, b) => b - a) }
		);
	};
	const rows = $derived(
		claims.flatMap((claim) =>
			(claim.value ?? []).map((link): Row => ({ link, state: linkSureness(claim, link.kind) }))
		)
	);
	const groups = $derived(
		[...SOURCE_KINDS, OWN_COLOUR, ...USE_LINK_KINDS].flatMap((kind) => {
			const all = rows.filter((r) => r.link.kind === kind);
			if (all.length === 0) return [];
			// Settings of one item can say the same thing twice.
			const own = joined([...new Map(all.map((r) => [JSON.stringify(r), r])).values()]);
			const states = own.map((r) => r.state).filter((s, i, list) => list.findIndex((o) => sameSureness(o, s)) === i);
			const settings = claims.filter((c) => c.state === 'confirmed_source' && c.value?.some((l) => l.kind === kind)).length;
			return [{ kind, own, states, settings }];
		})
	);
	const to = aside();
	/** Of what nothing is known but how often it is there. On a screen of the game that is said at its end. */
	const isBare = ({ link, nameless }: Shown) => !nameless && !!link.target && link.target.state !== 'resolved' && Object.keys(link).every((k) => ['kind', 'target', 'times', 'byCondition'].includes(k));
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	if (to) for (const { kind, own } of groups) for (const row of own.filter(isBare)) to.put([page.m.gap[row.link.target!.state as keyof typeof page.m.gap], ...(row.link.times ? [page.m.sameEntries(row.link.times)] : [])].join(' '), [m.kind[kind]]);
	const listed = $derived(to ? groups.map((g) => ({ ...g, own: g.own.filter((r) => !isBare(r)) })).filter((g) => g.own.length > 0) : groups);
	const entriesOf = (kind: LinkKind) => (kind === 'acquire_recycle' || kind === 'acquire_collect' || kind === 'dyes' ? m.entries[kind] : m.entries.other);
	const amountOf = (kind: LinkKind) => {
		const { gets, needs } = page.m.item;
		if (kind === 'recycle_for' || kind === 'collect_for') return gets;
		return kind === 'cost_of_buy' ? needs.buy : kind === 'cost_of_craft' ? needs.craft : needs.quest;
	};
</script>

{#snippet list(own: Shown[], several: boolean)}
	<ul>
		{#each own as { link, state, nameless }, i (i)}
			<li>
				{#if link.colours}{m.colours[link.colours]}:{/if}
				{#if nameless}
					<Digits text={m.nameless(nameless.length, nameless.join(' / '))} {page} />
				{:else}{@render what(link)}{/if}
				{#if several}<ClaimState claim={state} {page} />{/if}
			</li>
		{/each}
	</ul>
{/snippet}
{#snippet what(link: ItemLink)}
	{#if link.target}<TargetLink target={link.target} {page} />{/if}
	{#if link.choice}{m.oneOf}: {#each link.choice as target, j (j)}{j > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}{/if}
	{#if link.published !== undefined}<Digits text={m.oneKind(link.published)} {page} />{/if}
	{#if link.entries !== undefined}<Digits text={entriesOf(link.kind)(link.entries)} {page} />{/if}
	{#if link.quantity !== undefined}
		– <Digits text={amountOf(link.kind)(quantityText({ state: 'given', value: link.quantity }, page.m))} {page} />
	{/if}
	{#if link.byCondition}({page.m.meetsCondition}){/if}
	{#if link.tags}<Tags tags={link.tags} inline {page} />{/if}
	{#if link.level !== undefined}{page.m.level} {link.level}{/if}
	{#if link.list}{m.list[link.list]}{/if}
	{#if link.times}{page.m.sameEntries(link.times)}{/if}
{/snippet}

{#each listed as { kind, own, states, settings } (kind)}
	<h3>{#if NAMES_NOTHING.includes(kind)}{m.kind[kind]}{:else}{m.kind[kind]}{own.length > 1 ? ' ' : ''}{#if own.length > 1}<Digits text={`(${own.length})`} {page} />{/if}{/if}</h3>
	{#if settings > 1}<Aside words={m.severalSettings} />{/if}
	{#if states.length === 1}<ClaimState block claim={states[0]!} {page} />{/if}
	{#if kind === OWN_COLOUR}<p>{m.ownColourNote}</p>{:else if own.some((r) => Object.keys(r.link).length > 1)}{@render list(own.slice(0, LIMIT), states.length > 1)}{/if}
	{#if own.length > LIMIT}
		<details>
			<summary>{page.m.more(own.length - LIMIT)}</summary>
			{@render list(own.slice(LIMIT), states.length > 1)}
		</details>
	{/if}
	{#if own.some((r) => r.link.published !== undefined)}<Aside words={m.oneKindNote} />{/if}
	{#if kind === 'song_for'}<Aside words={m.songNote} />{/if}
{/each}
{#if rows.some((r) => LISTED_BY_CLIENT.includes(r.link.kind))}<Aside words={m.listNote} />{/if}
{#if rows.some((r) => r.link.entries !== undefined)}<Aside words={m.entriesNote} />{/if}
