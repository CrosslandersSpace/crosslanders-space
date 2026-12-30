<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText, timesBefore, type ListMark } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import Digits from './Digits.svelte';
	import GroupOf from './GroupOf.svelte';
	import Matches from './Matches.svelte';
	import Mention from './Mention.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * `raw`: the numbers are those of the entries in the game files, not what a player gets.
	 * `after`: what else is said of an entry, by its place.
	 * `pictured`: as pictures with their number, beside each other. What is any of a group shows some of its things.
	 * `marks`: of the lists that other entries have too. `prefix`: of their IDs on this page.
	 */
	let {
		slots,
		raw = false,
		pictured = false,
		marks = [],
		prefix = 'list',
		after,
		page
	}: { slots: Slot[]; raw?: boolean; pictured?: boolean; marks?: (ListMark | null)[]; prefix?: string; after?: Snippet<[number]>; page: PageContext } = $props();
	const pictureOf = pictures();
	const smallOf = (slot: Slot) => Object.fromEntries((thingsOf(slot) ?? []).flatMap((t) => { const p = pictureOf(t); return p && t.state === 'resolved' ? [[t.ref.id, p]] : []; }));
	const thingsOf = (slot: Slot) => (slot.kind === 'condition' ? slot.matches : slot.kind === 'choice' ? slot.items : null) ?? [];
	const number = (slot: Slot) => (slot.quantity.state === 'given' ? amount(slot) : '');
	const amount = ({ quantity }: Slot) =>
		raw && quantity.state === 'given' ? page.m.systems.raw(quantity.value) : quantityText(quantity, page.m);
</script>

{#if pictured}
	<ul class="row">
		{#each slots as slot, i (i)}
			<li>
				{#if slot.kind === 'target'}
					<Mention target={slot.target} picture={pictureOf(slot.target)} amount={number(slot)} {page} />
					{#if slot.conditional}<small>({page.m.conditional}){#if slot.tags?.length}<Tags tags={slot.tags} inline {page} />{/if}</small>{/if}
				{:else}<GroupOf {slot} small={smallOf(slot)} amount={number(slot)} list={marks[i] ? { id: `${prefix}-${marks[i].number}`, first: marks[i].first } : undefined} {page} />{/if}
				<!-- Words, which take a line of their own if they must. -->
				{#if number(slot) === ''}<small>{amount(slot)}</small>{/if}
				{#if timesBefore(slots, i) > 0}<small>{page.m.entryNumber(timesBefore(slots, i) + 1)}</small>{/if}
				{@render after?.(i)}
			</li>
		{/each}
	</ul>
{:else}<ul>
	{#each slots as slot, i (i)}
		<li>
			{#if slot.kind === 'target'}
				<TargetLink target={slot.target} {page} />
				{#if slot.conditional}({page.m.conditional}){/if}
			{:else}
				{slotText(slot, page.m)}
			{/if}
			<Digits text={amount(slot)} {page} />
			<!-- The game files can list the same thing twice. It stays twice, and does not look like a mistake. -->
			{#if timesBefore(slots, i) > 0}{page.m.entryNumber(timesBefore(slots, i) + 1)}{/if}
			{#if marks[i] && !marks[i].first}
				{#if slot.kind === 'condition'}<Tags tags={slot.tags} inline {page} />{/if}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an address on this page -->
				<p class="links"><a href="#{prefix}-{marks[i].number}">{page.m.asList(marks[i].number, thingsOf(slot).length)}</a></p>
			{:else if marks[i]}
				{#if slot.kind === 'condition'}<Tags tags={slot.tags} inline {page} />{/if}
				<p id="{prefix}-{marks[i].number}">{page.m.listNumber(marks[i].number)}{#if slot.kind === 'condition'}: {page.m.matches}{/if}</p>
				<Matches targets={thingsOf(slot)} {page} />
			{:else if slot.kind !== 'choice'}
				<Tags tags={slot.tags} inline matches={slot.kind === 'condition' ? slot.matches : undefined} {page} />
			{:else if slot.items}<Matches targets={slot.items} {page} />{/if}
			{@render after?.(i)}
		</li>
	{/each}
</ul>{/if}

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.5rem;
		margin: 0.25rem 0;
		padding: 0;
		list-style: none;
	}
	.row li {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		min-width: 0;
		gap: 0.25rem;
		margin: 0;
	}
	small {
		font-size: 0.8125rem;
	}
</style>
