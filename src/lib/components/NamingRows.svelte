<script lang="ts">
	import { collectionAnchor, listedPath } from '../contracts/links.ts';
	import type { ReferenceCondition } from '../contracts/references.ts';
	import type { ClaimState as State } from '../contracts/systems.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/**
	 * Records that name the thing of this page. `list`: the page of a list that shows it, for a type without pages
	 * of its own. `open`: somebody asked for this part of the list.
	 */
	let {
		rows,
		open = false,
		page
	}: {
		rows: { ref: EntityRef; state?: State | null; condition?: ReferenceCondition | null; list?: number | null }[];
		open?: boolean;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const LIMIT = 10;
	/** `twin`: another one here has the same name. */
	const named = $derived.by(() => {
		const words = rows.map((row) => ({ ...row, word: page.wordOf(row.ref) }));
		const all = words.map((w) => ({ ...w, twin: w.word !== null && words.filter((o) => o.word?.text === w.word!.text).length > 1 }));
		// What has no name in any language comes last, with a number instead.
		return [...all.filter((w) => w.word), ...all.filter((w) => !w.word)];
	});
</script>

{#snippet links(some: typeof named)}
	<ul class="links">
		{#each some as { ref, word, twin, state, condition, list } (ref.id)}
			<li>
				{#if typeof list === 'number'}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by listedPath -->
					<a href={listedPath('I03V', list, collectionAnchor(ref.id), page.locale)}>{#if word}<WordText {word} {page} />{:else}{m.gap.no_text} {m.systems.numberHere(ref.id)}{/if}</a>
					{#if word?.fallback}<small>[{word.fallback}]</small>{/if}
				{:else}
					<TargetLink target={{ state: 'resolved', ref }} {page} />
				{/if}
				{#if twin}{m.systems.numberHere(ref.id)}{/if}
				{#if condition?.kind === 'choice'}
					· {m.amongOptions(condition.options)}
				{:else if condition}
					{#if condition.kind === 'target'}({m.conditional}){:else if !condition.tags?.length}· {m.condition}{/if}
					<Tags tags={condition.tags} inline {page} />
				{/if}
				{#if state}<ClaimState claim={{ state, reasons: [] }} {page} />{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if named.length > 0}
	{@render links(named.slice(0, LIMIT))}
	{#if named.length > LIMIT}
		<details {open}>
			<summary>{m.more(named.length - LIMIT)}</summary>
			{@render links(named.slice(LIMIT))}
		</details>
	{/if}
{/if}
