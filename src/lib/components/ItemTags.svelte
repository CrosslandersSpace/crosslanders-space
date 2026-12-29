<script lang="ts">
	import { RARITIES } from '../contracts/assets.ts';
	import { viewById } from '../contracts/views.ts';
	import type { Shown } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import { searchQuery } from '../search-address.ts';
	import type { CategoryChoice } from '../server/read-model/item-page.ts';
	import GameText from './GameText.svelte';

	/** What a thing belongs to, in one line. Each is a link that fills the list with all that belong there too. */
	let { item, choices, page }: { item: Shown; choices: CategoryChoice[]; page: PageContext } = $props();
	const KINDS: CategoryChoice['kind'][] = ['rarity', 'series', 'decor_category', 'clothing_part', 'resource_family', 'food', 'tier', 'decor_style', 'clothing_style'];
	const all = $derived(
		KINDS.flatMap((kind) =>
			item.classification.flatMap((c) => {
				if (c.kind !== kind || !('label' in c.label)) return [];
				const { label } = c.label;
				const word = page.labelOf(c.label);
				const key = choices.find((o) => o.kind === kind && 'label' in o.name && o.name.label === label)?.key;
				return 'text' in word && !word.nameless ? [{ kind, word, key, step: kind === 'rarity' ? (RARITIES as readonly string[]).indexOf((key ?? '').split(':')[1] ?? '') : -1 }] : [];
			})
		)
	);
	/** Three grades and more, one after another, are one tag from the first to the last. */
	const grades = $derived(all.filter((t) => t.step >= 0).sort((a, b) => a.step - b.step));
	const range = $derived(grades.length > 2 && grades.every((g, i) => g.step === grades[0]!.step + i) ? [grades[0]!.word, grades.at(-1)!.word] as const : null);
	const tags = $derived(range ? all.filter((t) => t.step < 0) : all);
	/** With two grades none of them can be drawn. */
	const single = $derived(all.filter((t) => t.kind === 'rarity').length === 1);
</script>

{#if all.length > 0}
	<ul>
		{#if range}<li><span title={page.m.search.kinds.rarity}><GameText word={range[0]} {page} />{page.m.screen.upTo}<GameText word={range[1]} {page} /></span></li>{/if}
		{#each tags as { kind, word, key, step }, i (i)}
			<li>
				{#if key}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
					<a href="/{page.locale}/{viewById('I01V').path}{searchQuery({ text: '', categories: [key], method: null, ...(item.kind && kind === 'rarity' && { kind: item.kind }) })}" title={page.m.search.kinds[kind]} data-rarity={single && step >= 0 ? step : undefined}>{#if single && step > 0}<span class="stars" aria-hidden="true">{'★'.repeat(step)}</span>{/if}<GameText {word} {page} /></a>
				{:else}<span><GameText {word} {page} /></span>{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.35rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	/* The tag itself is flat, and what a finger hits is higher. */
	a,
	li > span {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0 0.7rem;
		border: solid transparent;
		border-width: 0.5rem 0;
		border-radius: 1.4rem;
		font-size: 0.8125rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button) padding-box;
	}
	a[data-rarity] {
		background-color: var(--rarity, var(--button));
	}
	a:hover {
		background-color: var(--chosen);
	}
	.stars {
		letter-spacing: -0.05em;
	}
	/* The colours of the grades, light enough for dark letters. The stars and the word say the same. */
	:global {
		[data-rarity='1'] {
			--rarity: #bfe6b0;
			--field: #4c7f4a;
		}
		[data-rarity='2'] {
			--rarity: #efb6ea;
			--field: #84427f;
		}
		[data-rarity='3'] {
			--rarity: #ffc29b;
			--field: #a4552c;
		}
		[data-rarity='4'] {
			--rarity: #ffdf7e;
			--field: #957112;
		}
		[data-rarity='5'] {
			--rarity: #a9ecf2;
			--field: #27798a;
		}
	}
</style>
