<script lang="ts">
	import { alike } from '../alike.ts';
	import { optionText } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, notStated, searchQuery, SONGS, type Conditions } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { CategoryChoice, SearchContent } from '../server/read-model/item-page.ts';
	import { ACQUISITION_METHODS, USES } from '../contracts/web.ts';
	import { FILTERS, iconOf, TOO_MANY } from '../item-icon.ts';
	import { collectDoubts } from '../doubts.ts';
	import AboutPage from './AboutPage.svelte';
	import Aside from './Aside.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import GameText from './GameText.svelte';
	import RecordNarrow from './RecordNarrow.svelte';
	import SearchResults from './SearchResults.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, pictures, here, chosen: open = null, page }: { content: SearchContent; pictures: Record<string, Picture>; here: string; /** The item that is open beside the list. */ chosen?: string | null; page: PageContext } = $props();
	const m = $derived(page.m);
	// What is said of the list stands at its own end, not at that of the item beside it.
	collectDoubts();
	const conditions = $derived(content.conditions);
	const nameOf = (choice: CategoryChoice) => {
		const word = page.labelOf(choice.name);
		return 'text' in word ? word : null;
	};
	const same = $derived(alike(content.categories, (c) => c.kind, (c) => c.name.state === 'no_text'));
	const groups = $derived(
		[...Map.groupBy(content.categories.filter((c) => !same.has(c)), (c) => c.kind)].map(([kind, choices]) => ({
			kind,
			choices: choices
				.map((c) => ({ key: c.key, word: nameOf(c) }))
				.sort((a, b) => (a.word?.text ?? '').localeCompare(b.word?.text ?? '', page.locale))
		}))
	);
	/** What most readers begin with. The other groups are behind "more". */
	const MAIN: string[] = ['decor_category', 'clothing_part', 'resource_family'] satisfies CategoryChoice['kind'][];
	const offered = $derived(new Set(groups.flatMap((g) => g.choices.map((c) => c.key))));
	/** What a thing is: a piece of furniture is no garment, so one choice is enough for all of these. */
	const main = $derived(content.kinds.length > 0 ? [] : groups.filter((g) => MAIN.includes(g.kind)));
	const mainKey = $derived(conditions.categories.findLast((c) => offered.has(c) && isMain(c)));
	/** An address may ask for two of them. */
	const kept = $derived(conditions.categories.filter((c) => (!offered.has(c) && !own.some((g) => g.choices.some((o) => o.key === c))) || (isMain(c) && c !== mainKey)));
	const kindsOf = $derived(Map.groupBy(content.categories, (c) => ('label' in c.name ? c.name.label : -1)));
	const icons = $derived(Object.fromEntries(content.results.map(({ ref, kind, categories }) => [ref.id, iconOf(kind, categories.flatMap((l) => ('label' in l ? (kindsOf.get(l.label) ?? []) : []).map((c) => c.kind)))])));
	const isMain = (key: string) => main.some((g) => g.kind === key.slice(0, key.indexOf(':')));
	/** The kind that was chosen, and what splits it: what only few have a value for or nearly all have in common does not. */
	const sort = $derived(content.kinds.find((k) => k.kind === conditions.kind));
	const own = $derived(
		FILTERS[sort?.kind ?? 'other'].flatMap((kind) => {
			const group = groups.find((g) => g.kind === kind);
			const choices = (group?.choices ?? [])
				.map((c) => ({ ...c, count: sort?.categories[c.key] ?? 0 }))
				.filter((c) => conditions.categories.includes(c.key) || (c.count > 0 && c.count <= TOO_MANY * sort!.total));
			// The others would be missing without a word. If it is said of none there is nothing to choose.
			const none = notStated(kind);
			const without = sort?.categories[none] ?? 0;
			if (choices.length === 0 && !conditions.categories.includes(none)) return [];
			const all = without > 0 || conditions.categories.includes(none) ? [...choices, { key: none, word: { text: m.search.notStated, fallback: null, ours: true as const }, count: without }] : choices;
			return all.length > 1 || conditions.categories.includes(none) ? [{ kind, choices: all }] : [];
		})
	);
	/** The others: of a chosen kind only what is in use, because nothing else can be found with them. */
	const rest = $derived(
		groups.flatMap((g) => {
			if (main.includes(g) || own.some((o) => o.kind === g.kind)) return [];
			const choices = g.choices.filter((c) => !sort || conditions.categories.includes(c.key) || (sort.categories[c.key] ?? 0) > 0);
			return choices.length > 0 ? [{ kind: g.kind, choices: choices.map((c) => ({ ...c, count: null })) }] : [];
		})
	);
	/** A choice there must not be out of sight. */
	const more = $derived(conditions.side !== undefined || conditions.dyed !== undefined || conditions.order !== undefined || conditions.categories.some((c) => !isMain(c) && !own.some((g) => g.choices.some((o) => o.key === c))));
	/** A condition that is set must not be out of sight. */
	const isNarrow = $derived(more || conditions.categories.length > 0 || conditions.method !== null || conditions.use !== undefined);
	const chosen = $derived(content.categories.filter((c) => conditions.categories.includes(c.key)));
	const any = $derived(
		conditions.text !== '' || conditions.categories.length > 0 || conditions.method !== null || conditions.kind !== undefined || conditions.side !== undefined || conditions.dyed !== undefined || conditions.use !== undefined || content.tooLong
	);
	/** Their characters say nothing about how a name is read. */
	const byCharacter = $derived(conditions.order === 'name' && /^(ja|zh)/.test(page.locale));
	const without = (change: Partial<Conditions>) => here + searchQuery({ ...conditions, ...change });
</script>

{#snippet classes(group: { kind: CategoryChoice['kind']; choices: { key: string; word: ReturnType<typeof nameOf>; count: number | null }[] })}
	<label for="search-{group.kind}">{m.search.kinds[group.kind]}</label>
	<select id="search-{group.kind}" name="category" aria-describedby={group.kind === 'season' ? 'search-season-note' : undefined}>
		<option value="">{m.search.noChoice}</option>
		{#each group.choices as { key, word, count } (key)}
			<option value={key} lang={word?.fallback ?? page.locale} selected={conditions.categories.includes(key)}>{word && optionText(word)}{count === null ? '' : ` (${count})`}</option>
		{/each}
	</select>
	{#if group.kind === 'season'}<p class="note" id="search-season-note">{m.search.seasonNote}</p>{/if}
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<div class="panel">
<!-- Made anew for every search: a choice that was taken back must not stay in a field. -->
{#key searchQuery(conditions)}
	<form class="search" role="search" aria-label={m.search.items} action="{here}#found" method="get">
		<div class="words">
		<label class="raw" for="search-text">{m.search.text}</label>
		<input
			id="search-text"
			type="search"
			placeholder={m.item.bag.search}
			name="q"
			value={conditions.text}
			maxlength={MAX_TEXT}
			autocomplete="off"
			aria-describedby={content.tooLong ? 'search-problem' : undefined}
			aria-invalid={content.tooLong ? 'true' : undefined}
		/>
		<button type="submit" aria-label={m.search.submit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z" /></svg></button>
		</div>
		{#each kept as category (category)}
			<input type="hidden" name="category" value={category} />
		{/each}
		{#if conditions.kind}<input type="hidden" name="kind" value={conditions.kind} />{/if}
		{#if content.kinds.length > 0}
			<!-- Behind one button: the tray below needs the room. It works without a script. -->
			<button class="now" type="button" popovertarget="kinds"><span class="raw">{m.search.type}: </span>{#if conditions.kind}<ItemIcon kind={conditions.kind} />{m.item.kinds[conditions.kind]}{:else}{m.item.bag.all}{/if} <span aria-hidden="true">▾</span></button>
			<nav id="kinds" popover aria-label={m.search.type}>
				<ul class="kinds">
					<li><a href={without({ kind: undefined, categories: [] })} aria-current={conditions.kind ? undefined : 'true'}>{m.item.bag.all}</a></li>
					{#each content.kinds as { kind, total } (kind)}
						<!-- Another kind has other conditions. The words and the way stay. -->
						<li><a href={without({ kind, categories: [] })} aria-current={kind === conditions.kind ? 'true' : undefined}><ItemIcon {kind} />{m.item.kinds[kind]} <small>{total}</small></a></li>
					{/each}
				</ul>
			</nav>
		{/if}
		<details class="narrow" open={isNarrow}>
		<summary>{m.screen.narrow}</summary>
		<div class="few">
		{#each own as group (group.kind)}<div>{@render classes(group)}</div>{/each}
		{#if main.length > 0}
			<div>
			<label for="search-kind">{m.search.type}</label>
			<select id="search-kind" name="category">
				<option value="">{m.search.noChoice}</option>
				{#each main as group (group.kind)}
					<optgroup label={m.search.kinds[group.kind]}>
						{#each group.choices as { key, word } (key)}
							<option value={key} lang={word?.fallback ?? page.locale} selected={key === mainKey}>{word && optionText(word)}</option>
						{/each}
					</optgroup>
				{/each}
			</select>
			</div>
		{/if}
		<div>
		<label for="search-method">{m.search.method}</label>
		<select id="search-method" name="method">
			<option value="">{m.search.noChoice}</option>
			{#each ACQUISITION_METHODS as method (method)}
				<option value={method} selected={method === conditions.method}>{m.method[method]}</option>
			{/each}
		</select>
		</div>
		<div>
		<label for="search-use">{m.uses}</label>
		<select id="search-use" name="use">
			<option value="">{m.search.noChoice}</option>
			{#each USES as use (use)}
				<option value={use} selected={use === conditions.use}>{m.use[use]}</option>
			{/each}
		</select>
		</div>
		</div>
		<div class="few">
			{#each rest as group (group.kind)}{@render classes(group)}{/each}
			{#if same.size > 0}<p class="note">{m.alikeLabels(same.size)}</p>{/if}
			{#if content.sides.length > 0}
				<label for="search-side">{m.search.side}</label>
				<select id="search-side" name="side">
					<option value="">{m.search.noChoice}</option>
					{#each content.sides as side (side)}
						<option value={side} selected={side === conditions.side}>{m.systems.surface[side]}</option>
					{/each}
				</select>
			{/if}
			{#if content.dyes}
				<label for="search-dye">{m.search.dye}</label>
				<select id="search-dye" name="dye">
					<option value="">{m.search.noChoice}</option>
					<option value="stated" selected={conditions.dyed}>{m.search.dyeStated}</option>
				</select>
			{/if}
			<label for="search-order">{m.search.order}</label>
			<select id="search-order" name="order" aria-describedby={byCharacter ? 'search-order-note' : undefined}>
				<option value="">{m.search.orders.usual}</option>
				<option value="name" selected={conditions.order === 'name'}>{m.search.orders.name}</option>
			</select>
			{#if byCharacter}<p class="note" id="search-order-note">{m.search.orderNote}</p>{/if}
		</div>
		<button class="apply" type="submit">{m.search.submit}</button>
		<p class="links"><a href="{here}{SONGS}">{m.songs.list}</a></p>
		</details>
	</form>
{/key}

{#if chosen.length > 0 || conditions.method || conditions.side || conditions.dyed || conditions.use}
	<h2 class="raw">{m.search.chosen}</h2>
	<ul class="links taken">
		{#each chosen as c (c.key)}
			<li>
				<a href={without({ categories: conditions.categories.filter((k) => k !== c.key) })}
					>{m.search.remove}: {m.search.kinds[c.kind]} – <GameText word={nameOf(c)} {page} /></a
				>
			</li>
		{/each}
		{#if conditions.method}
			<li>
				<a href={without({ method: null })}
					>{m.search.remove}: {m.search.method} – {m.method[conditions.method]}</a
				>
			</li>
		{/if}
		{#if conditions.use}
			<li><a href={without({ use: undefined })}>{m.search.remove}: {m.uses} – {m.use[conditions.use]}</a></li>
		{/if}
		{#if conditions.side}
			<li>
				<a href={without({ side: undefined })}
					>{m.search.remove}: {m.search.side} – {m.systems.surface[conditions.side]}</a
				>
			</li>
		{/if}
		{#if conditions.dyed}
			<li><a href={without({ dyed: undefined })}>{m.search.remove}: {m.search.dye} – {m.search.dyeStated}</a></li>
		{/if}
	</ul>
{/if}

</div>
<div class="found">
{#snippet results()}
	<SearchResults {content} own chosen={open} {pictures} {icons} conditional={any} clear={here} hrefOf={(n) => here + searchQuery(conditions, n, content.release) + '#found'} nearHref={(text) => here + searchQuery({ text, categories: [], method: null, ...(conditions.side && { side: conditions.side }) }) + '#found'} {page} />
	{#if content.unnamed > 0}<Aside words={m.unnamed(content.unnamed)} />{/if}
	{#if content.notShown > 0}<Aside words={m.notShown.names(content.notShown)} />{/if}
{/snippet}
{#if content.results.length > 0}
	<RecordNarrow {conditions} {page}>{@render results()}</RecordNarrow>
{:else}
	{@render results()}
{/if}
{#if content.withheld > 0}<Aside words={m.notListed(content.withheld)} />{/if}
<AboutPage {page} />
</div>

<style>
	.panel,
	.found {
		min-width: 0;
	}
	.panel form {
		max-width: none;
	}
	.words {
		display: flex;
		gap: 0.4rem;
	}
	.words input {
		flex: 1;
	}
	.panel .words button {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.75rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--chosen);
	}
	.words svg {
		width: 1.4rem;
		fill: currentColor;
	}
	.panel :is(input, select, button) {
		border-radius: 1.4rem;
		padding-inline: 1rem;
	}
	.panel .now {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		margin: 0;
		border-color: var(--line);
		font-weight: 700;
		background: none;
		cursor: pointer;
	}
	.now:hover {
		background: var(--chosen);
	}
	.panel .apply {
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
	.few {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: 0 0.75rem;
	}
	.narrow summary {
		padding-block: 0.6rem;
		font-size: 0.875rem;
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
	.kinds {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.kinds li {
		margin: 0;
	}
	.kinds a {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		padding: 0.25rem 0.9rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	.kinds a:is([aria-current], :hover) {
		background: var(--chosen);
	}
	.kinds small {
		font-weight: 400;
		color: var(--ink-quiet);
	}
	.panel :global(svg) {
		width: 1.5rem;
		fill: currentColor;
	}
	.found :global(form.records :is(summary, summary h2)) {
		font-size: 0.875rem;
		font-weight: 400;
	}
	.few label {
		font-size: 0.875rem;
	}
	.taken a {
		font-size: 0.875rem;
	}
	.found :global(#found) {
		margin-block: 0.25rem;
		font-size: 0.875rem;
		color: var(--quiet);
	}
	/* A tray of pictures. The one that is open has an edge. */
	:global([data-screen] .results[data-look='tiles']) {
		grid-template-columns: repeat(auto-fill, minmax(5.6rem, 1fr));
		gap: 0.4rem;
		margin: 0;
	}
	:global([data-screen] [data-look='tiles'] > li) {
		padding: 0.3rem;
		border-radius: 0.9rem;
	}
	:global([data-screen] [data-look='tiles'] > li:hover) {
		background: var(--button);
	}
	:global([data-screen] [data-look='tiles'] > li:has(> a[aria-current])) {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	:global([data-screen] [data-look='tiles'] > li > a) {
		font-size: 0.75rem;
		line-height: 1.3;
		word-break: auto-phrase;
		text-decoration: none;
		color: var(--ink);
	}
	:global([data-screen] [data-look='tiles'] .note) {
		margin: 0;
		font-size: 0.75rem;
	}
</style>
