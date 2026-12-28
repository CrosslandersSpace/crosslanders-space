<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Slot } from '../contracts/web.ts';
	import { quantityText, slotText, timesBefore, type ListMark } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import Matches from './Matches.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/**
	 * `raw`: the numbers are those of the entries in the game files, not what a player gets.
	 * `after`: what else is said of an entry, by its place.
	 * `marks`: of the lists that other entries have too. `prefix`: of their IDs on this page.
	 */
	let {
		slots,
		raw = false,
		marks = [],
		prefix = 'list',
		after,
		page
	}: { slots: Slot[]; raw?: boolean; marks?: (ListMark | null)[]; prefix?: string; after?: Snippet<[number]>; page: PageContext } = $props();
	const thingsOf = (slot: Slot) => (slot.kind === 'condition' ? slot.matches : slot.kind === 'choice' ? slot.items : null) ?? [];
	const amount = ({ quantity }: Slot) =>
		raw && quantity.state === 'given' ? page.m.systems.raw(quantity.value) : quantityText(quantity, page.m);
</script>

<ul>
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
</ul>
