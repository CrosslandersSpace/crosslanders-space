<script lang="ts">
	import { resolve } from '$app/paths';
	import { filterQuery, NO_TEXT, WAYS, type FilterConditions, type Mark, type Way } from '../filters.ts';
	import { languageOf, optionText } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, siteQuery } from '../search-address.ts';
	import type { Filter } from '../server/read-model/narrow.ts';
	import Digits from './Digits.svelte';
	import FoundAs from './FoundAs.svelte';
	import GameText from './GameText.svelte';
	import NearNames from './NearNames.svelte';

	/**
	 * The form that narrows a list: a plain form, so it works without scripts and its result is an address.
	 * `list`: the part of the view that is open, which stays open. `open`: the word in the field for the name, which then is in sight, and only the other choices are folded.
	 * `behind`: all of it opens from one button, and what was chosen stays in sight.
	 */
	let { filter, list, here, open: asked = '', behind = false, page }: { filter: Filter; list: string | null; here: string; open?: string; behind?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	/** Nothing to type where the things have no name. */
	const open = $derived(WAYS[filter.list].length > 0 ? asked : '');
	const f = $derived(m.filter);
	const now = $derived<FilterConditions>({ text: filter.text, way: filter.way, marks: filter.chosen.map((k) => k.key) });
	const hrefWith = (change: Partial<FilterConditions>) => here + filterQuery(list, { ...now, ...change });
	const titles = $derived<Record<Mark['group'], string>>({
		...m.search.kinds,
		...m.systems.groups,
		errand_list: m.errandGroup,
		station: m.station,
		tool: m.systems.tool,
		gives: m.sell,
		season: m.systems.season,
		recipient_kind: m.systems.recipients,
		method: m.acquisition,
		...f.groups
	});
	/** What the game calls it, or our own word. */
	const wordOf = (k: Mark) =>
		'name' in k ? page.labelOf(k.name) : 'ref' in k ? page.wordOf(k.ref) : 'questKind' in k ? page.kindOf(k.questKind) : null;
	const textOf = (k: Mark): { text: string; language: string | null } => {
		const word = wordOf(k);
		if (word && 'text' in word) return { text: optionText(word), language: languageOf(word, page.locale) ?? null };
		if ('questKind' in k) return { text: m.questKinds[k.questKind], language: null };
		if ('ref' in k) return { text: `${m.gap.no_text} ${m.systems.numberHere(k.ref.id)}`, language: null };
		if (!('word' in k)) return { text: m.unknown, language: null };
		if (k.word === NO_TEXT) return { text: m.gap.no_text, language: null };
		const words: Partial<Record<Mark['group'], Record<string, string>>> = {
			role: f.roles,
			deal: f.goods.deals,
			goal: m.objectiveKind,
			recipient_kind: m.systems.recipientKinds,
			method: m.method,
			emote_kind: m.systems.emoteKinds,
			input: m.guidance.input,
			event_part: m.recorded.activityPart
		};
		return { text: words[k.group]?.[k.word] ?? m.unknown, language: null };
	};
	const groups = $derived(
		[...Map.groupBy(filter.options, (o) => o.group)].map(([group, options]) => ({
			group,
			options: options.map((o) => ({ key: o.key, count: o.count, ...textOf(o) })).sort((a, b) => a.text.localeCompare(b.text, page.locale))
		}))
	);
	const ways = $derived<readonly Way[]>(WAYS[filter.list]);
	const chosen = $derived(filter.chosen.map((k) => ({ key: k.key, group: k.group, ...textOf(k), word: wordOf(k) })));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet field()}
	<input
		id="filter-text"
		type="search"
		name="q"
		placeholder={open || undefined}
		value={filter.text}
		maxlength={MAX_TEXT}
		autocomplete="off"
		aria-describedby={filter.tooLong ? 'filter-problem' : undefined}
		aria-invalid={filter.tooLong ? 'true' : undefined}
	/>
{/snippet}
{#snippet choices()}
	{#if ways.length > 1}
		<label for="filter-by">{f.by}</label>
		<select id="filter-by" name="by">
			{#each ways as way (way)}<option value={way} selected={way === filter.way}>{f.ways[way]}</option>{/each}
		</select>
	{/if}
	{#if groups.length > 0}
		<label for="filter-kind">{f.kind}</label>
		<select id="filter-kind" name="kind" aria-describedby="filter-kind-note">
			<option value="">{m.search.noChoice}</option>
			{#each groups as { group, options } (group)}
				<optgroup label={titles[group]}>
					{#each options as o (o.key)}<option value={o.key} lang={o.language ?? undefined}>{o.text} ({o.count})</option>{/each}
				</optgroup>
			{/each}
		</select>
		<p class="note" id="filter-kind-note">{m.search.categoryNote} {#if filter.unnamed > 0}{m.alikeLabels(filter.unnamed)}{/if}</p>
	{/if}
{/snippet}
{#snippet form()}
	<!-- Made anew for every address: a choice that was taken back must not stay in a field. -->
	{#key hrefWith({})}
		<!-- What was found is below the form: the address leads there. -->
		<form class={['search', open && 'short']} role="search" aria-label={f.title} action="{here}#found" method="get">
			{#if list}<input type="hidden" name="list" value={list} />{/if}
			{#each filter.chosen as k (k.key)}<input type="hidden" name="kind" value={k.key} />{/each}
			{#if open}
				<div class="line">
					<label class="raw" for="filter-text">{ways.length > 1 ? f.text : f.name}</label>
					{@render field()}
					<button type="submit">{f.submit}</button>
				</div>
				<details open={filter.chosen.length > 0 || (filter.way !== null && filter.way !== ways[0])}>
					<summary>{f.title}</summary>
					{@render choices()}
				</details>
			{:else}
				{#if ways.length > 0}
					<label for="filter-text">{ways.length > 1 ? f.text : f.name}</label>
					{@render field()}
				{/if}
				{@render choices()}
				<button type="submit">{f.submit}</button>
			{/if}
		</form>
	{/key}
{/snippet}
{#if behind}
	<button class="opens" type="button" popovertarget="narrow" data-set={filter.active ? '' : undefined}>{m.screen.narrow}</button>
	<div id="narrow" popover role="group" aria-label={m.screen.narrow}>{@render form()}</div>
{:else if open}{@render form()}{:else}
	<details open={filter.active || filter.ignored}><summary>{f.title}</summary>{@render form()}</details>
{/if}
{#if filter.active || filter.ignored}
	{#if filter.ignored}<p>{m.search.ignored}</p>{/if}
	{#if filter.tooLong}
		<p id="found"><span id="filter-problem">{m.search.tooLong(MAX_TEXT)}</span></p>
	{:else}
		<p id="found"><Digits text={f.found(filter.found, filter.all)} {page} /></p>
		{#if filter.text && filter.way}<p>{f.ways[filter.way]}: {filter.text}</p>{/if}
		{#if filter.text && filter.way?.endsWith('_condition')}<p class="note">{f.conditionNote}</p>{/if}
		{#if filter.found === 0}
			<p>{f.nothing} {m.search.nothingAdvice}</p>
			<NearNames names={filter.near} level={2} hrefOf={(text) => hrefWith({ text, marks: [] }) + '#found'} {page} />
			{#if filter.text}<p class="links"><a href={resolve('/[locale]/search', { locale: page.locale }) + siteQuery({ text: filter.text, type: null })}>{m.search.site}: {filter.text}</a></p>{/if}
		{/if}
		{#if filter.foreign.total > 0}
			<details>
				<summary><Digits text={f.foreign(filter.foreign.total)} {page} /></summary>
				{#if filter.foreign.total > filter.foreign.first.length}<p>{f.foreignFirst(filter.foreign.first.length)}</p>{/if}
				<ul>
					{#each filter.foreign.first as { ref, match } (ref.id)}
						<li><GameText word={page.wordOf(ref)} {page} /><FoundAs {match} {page} /></li>
					{/each}
				</ul>
			</details>
		{/if}
	{/if}
	{#if chosen.length > 0 || filter.active || (filter.other && filter.other.found > 0)}
		<ul class="links">
			{#each chosen as k (k.key)}
				<li>
					<a href={hrefWith({ marks: now.marks.filter((key) => key !== k.key) })}
						>{m.search.remove}: {titles[k.group]} – <GameText word={k.word} otherwise={k.text} {page} /></a
					>
				</li>
			{/each}
			{#if filter.other && filter.other.found > 0}
				<li><a href={hrefWith({ way: filter.other.way })}>{f.ways[filter.other.way]} (<Digits text={String(filter.other.found)} {page} />)</a></li>
			{/if}
			{#if filter.active}<li><a href={here + filterQuery(list, { text: '', way: null, marks: [] })}>{m.search.clear}</a></li>{/if}
		</ul>
	{/if}
{/if}

<style>
	.opens {
		min-height: 2.75rem;
		width: auto;
		margin: 0;
		padding-inline: 1rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	.opens:is(:hover, [data-set]) {
		background: var(--chosen);
	}
	[popover] {
		width: min(26rem, 100% - 1.5rem);
		max-height: 90svh;
		margin: auto;
		padding: 0.75rem;
		border: 0;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	[popover]::backdrop {
		background: var(--veil);
	}
	/* The field, and beside it the button for all else. */
	.short {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		max-width: none;
		margin: 0 0 0.5rem;
	}
	.short > .line {
		flex: 0 1 26rem;
		min-width: min(100%, 14rem);
	}
	.short > details {
		margin: 0;
	}
	.short > details[open] {
		flex: 1 0 100%;
		max-width: 26rem;
	}
	.short > details > summary {
		width: fit-content;
		box-sizing: border-box;
		min-height: 2.75rem;
		padding: 0.5rem 1rem;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		background: var(--button);
	}
	/* The field and its button are one thing. */
	.line {
		display: flex;
		max-width: 30rem;
		border: 1px solid var(--quiet);
		border-radius: 1.4rem;
		background: var(--paper);
	}
	.line :is(input, button) {
		margin: 0;
		border: 0;
		border-radius: 1.4rem;
		color: var(--ink);
	}
	.line input {
		flex: 1;
		padding-inline: 1rem;
		background: none;
	}
	.line button {
		width: auto;
		padding-inline: 1.1rem;
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
</style>
