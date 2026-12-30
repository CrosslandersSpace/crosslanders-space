<script lang="ts" generics="Row extends Pick<Acquisition, 'via' | 'level' | 'quantity'>">
	import type { Snippet } from 'svelte';
	import type { Acquisition } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import { giverOf } from '../givers.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import { pictures } from '../pictured.ts';
	import Giver from './Giver.svelte';
	import Mention from './Mention.svelte';
	import ViaLink from './ViaLink.svelte';

	/**
	 * What people give: under each person their quests or levels, with the level and the number where they are known. Many quests can
	 * give the same thing, so they stand behind each other and not below each other. `after`: what else is to be said of one.
	 */
	let { rows, after, page }: { rows: Row[]; after?: Snippet<[Row]>; page: PageContext } = $props();
	const m = $derived(page.m);
	const pictureOf = pictures();
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const people = [...Map.groupBy(rows.map((row) => ({ row, from: giverOf(row.via) })), ({ from }) => from?.who.ref.id ?? '').values()]
		.map((all) => ({ from: all[0]!.from, rows: all.map((a) => a.row).sort((a, b) => (a.level ?? Infinity) - (b.level ?? Infinity)) }))
		// Those of whom nobody is known come last.
		.sort((a, b) => Number(!a.from) - Number(!b.from));
</script>

<ul class="people">
	{#each people as { from, rows: own }, i (i)}
		<li>
			{#if from}<Giver who={from.who} face={from.face} {page} />{/if}
			<ul class="quests">
				{#each own as row, j (j)}
					<li>
						{#if row.level !== null}<b class="level">{m.level} {row.level}</b>{/if}
						{#if row.via.state === 'resolved' && row.via.ref.type === 'item'}<Mention target={row.via} picture={pictureOf(row.via)} {page} />{:else if row.via.state === 'resolved' && !(from && (row.via.ref.type === 'progression' || row.via.ref.type === 'character'))}<ViaLink via={row.via} level={row.level} {page} />{/if}
						{#if row.quantity.state === 'given'}<Digits text={quantityText(row.quantity, m)} {page} />{/if}
						{@render after?.(row)}
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	.people {
		display: grid;
		gap: 0.25rem;
	}
	/* One line for a person, as long as there is room. */
	.people > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
	}
	.quests {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
	}
	.quests > li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 2.75rem;
	}
	.quests > li > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	.level {
		padding: 0.1rem 0.6rem;
		border-radius: 1rem;
		font-size: 0.8125rem;
		background: var(--button);
	}
</style>
