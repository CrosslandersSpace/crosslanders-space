<script lang="ts">
	import { collectionPath, dialoguePath, rolePath } from '../contracts/links.ts';
	import type { ReferenceCondition } from '../contracts/references.ts';
	import type { ClaimState as State } from '../contracts/systems.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/**
	 * Records that name the thing of this page. `list`: the page of a list that shows it, for a type without pages
	 * of its own, and `part` what to open there. `open`: somebody asked for this part of the list.
	 */
	let {
		rows,
		open = false,
		dialogues = [],
		page
	}: {
		rows: { ref: EntityRef; state?: State | null; condition?: ReferenceCondition | null; list?: number | null; part?: string | null }[];
		open?: boolean;
		/** Quests among them with a link to their dialogue too. */
		dialogues?: string[];
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const LIMIT = 10;
	/** `twin`: how many before it have the same name. */
	const lines = $derived.by(() => {
		const words = rows.flatMap((row) => {
			const word = page.wordOf(row.ref);
			return word ? [{ ...row, word }] : [];
		});
		return words.map((w, i) => ({ ...w, twin: words.slice(0, i).filter((o) => o.word.text === w.word.text).length }));
	});
</script>

{#snippet links(some: typeof lines)}
	<ul class="links">
		{#each some as { ref, word, twin, state, condition, list, part } (ref.id)}
			<li>
				{#if typeof list === 'number'}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by listedPath and rolePath -->
					<a href={ref.type === 'guild_role' ? rolePath(list, ref.id, page.locale) : collectionPath({ page: list, part }, ref.id, page.locale)}><WordText {word} {page} /></a><ShownIn languages={[word.fallback]} {page} />
				{:else}
					<TargetLink target={{ state: 'resolved', ref }} {page} />
				{/if}
				{#if dialogues.includes(ref.id)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by dialoguePath -->
					<a href={dialoguePath(ref.id, page.locale)}>({m.dialogue.ofQuest}<span class="raw">: <WordText {word} {page} /></span>)</a>
				{/if}
				{#if twin > 0}({m.screen.other(twin + 1)}){/if}
				{#if condition?.kind === 'choice'}
					· {m.amongOptions(condition.options)}
				{:else if condition?.kind === 'listed'}
					({m.meetsCondition})
				{:else if condition}
					{#if condition.kind === 'target'}({m.conditional}){:else if !condition.tags?.length}· {m.condition}{/if}
					<Tags tags={condition.tags} inline {page} />
				{/if}
				{#if state}<ClaimState claim={{ state, reasons: [] }} {page} />{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if lines.length > 0}
	{@render links(lines.slice(0, LIMIT))}
	{#if lines.length > LIMIT}
		<details {open}>
			<summary>{m.more(lines.length - LIMIT)}</summary>
			{@render links(lines.slice(LIMIT))}
		</details>
	{/if}
{/if}
{#if lines.length < rows.length}<p class="note">{m.notListed(rows.length - lines.length)}</p>{/if}
