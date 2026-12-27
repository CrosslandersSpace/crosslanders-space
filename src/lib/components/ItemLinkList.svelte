<script lang="ts">
	import { sameSureness } from '../claims.ts';
	import type { ItemLink, LinkKind } from '../contracts/item-links.ts';
	import type { Claim, ClaimReason } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Ways that no list of the page above has, by kind. The first ones are open, the rest is behind its number. */
	let { claims, page }: { claims: Claim<ItemLink[]>[]; page: PageContext } = $props();
	const m = $derived(page.m.itemLinks);
	const LIMIT = 10;
	/** A claim says at once why its ways are open. These reasons are about some kinds only. */
	const ABOUT: Partial<Record<ClaimReason, LinkKind[]>> = {
		yield_only_selected_by_tags: ['acquire_recycle', 'acquire_collect'],
		shop_section_does_not_say_it_is_sold: ['shop_section'],
		link_meaning_only_from_pattern: ['dye_of_station', 'step_of_tool', 'song_for']
	};
	type Row = { link: ItemLink; state: Pick<Claim<unknown>, 'state' | 'reasons'> };
	const rows = $derived(
		claims.flatMap(({ state, reasons, value }) =>
			(value ?? []).map((link): Row => ({ link, state: { state, reasons: reasons.filter((r) => ABOUT[r]?.includes(link.kind) ?? true) } }))
		)
	);
	const groups = $derived(
		[...Map.groupBy(rows, (r) => r.link.kind)].map(([kind, all]) => {
			// Settings of one item can say the same thing twice.
			const own = all.filter((r, i) => all.findIndex((o) => JSON.stringify(o) === JSON.stringify(r)) === i);
			const states = own.map((r) => r.state).filter((s, i, list) => list.findIndex((o) => sameSureness(o, s)) === i);
			return { kind, own, states };
		})
	);
	const entriesOf = (kind: LinkKind) => (kind === 'acquire_recycle' || kind === 'acquire_collect' || kind === 'dyes' ? m.entries[kind] : m.entries.other);
	const gives = (kind: LinkKind) => kind === 'recycle_for' || kind === 'collect_for';
</script>

{#snippet list(own: Row[], several: boolean)}
	<ul>
		{#each own as { link, state }, i (i)}
			<li>
				{#if link.colours}{m.colours[link.colours]}:{/if}
				{#if link.target}<TargetLink target={link.target} {page} />{/if}
				{#if link.choice}{m.oneOf}: {#each link.choice as target, j (j)}{j > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}{/if}
				{#if link.published !== undefined}<Digits text={m.oneKind(link.published)} {page} />{/if}
				{#if link.entries !== undefined}<Digits text={entriesOf(link.kind)(link.entries)} {page} />{/if}
				{#if link.quantity !== undefined}
					– <Digits text={(gives(link.kind) ? page.m.item.gets : page.m.item.needs.quest)(String(link.quantity))} {page} />
				{/if}
				{#if link.byCondition}({page.m.meetsCondition}){/if}
				{#if link.tags}<Tags tags={link.tags} inline {page} />{/if}
				{#if link.times}{page.m.sameEntries(link.times)}{/if}
				{#if several}<ClaimState claim={state} {page} />{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#each groups as { kind, own, states } (kind)}
	<h3>{m.kind[kind]} <Digits text={`(${own.length})`} {page} /></h3>
	{#if states.length === 1}<ClaimState block claim={states[0]!} {page} />{/if}
	{@render list(own.slice(0, LIMIT), states.length > 1)}
	{#if own.length > LIMIT}
		<details>
			<summary>{page.m.more(own.length - LIMIT)}</summary>
			{@render list(own.slice(LIMIT), states.length > 1)}
		</details>
	{/if}
	{#if own.some((r) => r.link.published !== undefined)}<p class="note">{m.oneKindNote}</p>{/if}
	{#if own.some((r) => r.link.entries !== undefined)}<p class="note">{m.entriesNote}</p>{/if}
{/each}
