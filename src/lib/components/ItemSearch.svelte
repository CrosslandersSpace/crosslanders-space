<script lang="ts">
	import { alike } from '../alike.ts';
	import { optionText } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, searchQuery, SONGS, type Conditions } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { CategoryChoice, SearchContent } from '../server/read-model/item-page.ts';
	import { ACQUISITION_METHODS, USES } from '../contracts/web.ts';
	import GameText from './GameText.svelte';
	import RecordNarrow from './RecordNarrow.svelte';
	import SearchResults from './SearchResults.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, pictures, here, page }: { content: SearchContent; pictures: Record<string, Picture>; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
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
	const isMain = (key: string) => MAIN.includes(key.slice(0, key.indexOf(':')));
	/** A choice there must not be out of sight. */
	const more = $derived(conditions.side !== undefined || conditions.dyed !== undefined || conditions.order !== undefined || conditions.categories.some((c) => !isMain(c)));
	const chosen = $derived(content.categories.filter((c) => conditions.categories.includes(c.key)));
	const any = $derived(
		conditions.text !== '' || conditions.categories.length > 0 || conditions.method !== null || conditions.side !== undefined || conditions.dyed !== undefined || conditions.use !== undefined || content.tooLong
	);
	/** Their characters say nothing about how a name is read. */
	const byCharacter = $derived(conditions.order === 'name' && /^(ja|zh)/.test(page.locale));
	const without = (change: Partial<Conditions>) => here + searchQuery({ ...conditions, ...change });
</script>

{#snippet classes(group: (typeof groups)[number])}
	<label for="search-{group.kind}">{m.search.kinds[group.kind]}</label>
	<select id="search-{group.kind}" name="category">
		<option value="">{m.search.noChoice}</option>
		{#each group.choices as { key, word } (key)}
			<option value={key} lang={word?.fallback ?? page.locale} selected={conditions.categories.includes(key)}>{word && optionText(word)}</option>
		{/each}
	</select>
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<div class="book">
<div class="panel">
<p class="links"><a href="{here}{SONGS}">{m.songs.find}</a></p>
<!-- Made anew for every search: a choice that was taken back must not stay in a field. -->
{#key searchQuery(conditions)}
	<form class="search" role="search" aria-label={m.search.items} action="{here}#found" method="get">
		<label for="search-text">{m.search.text}</label>
		<input
			id="search-text"
			type="search"
			name="q"
			value={conditions.text}
			maxlength={MAX_TEXT}
			autocomplete="off"
			aria-describedby={content.tooLong ? 'search-problem' : undefined}
			aria-invalid={content.tooLong ? 'true' : undefined}
		/>
		{#each conditions.categories.filter((key) => !offered.has(key)) as category (category)}
			<input type="hidden" name="category" value={category} />
		{/each}
		{#each groups.filter((g) => MAIN.includes(g.kind)) as group (group.kind)}{@render classes(group)}{/each}
		<label for="search-method">{m.search.method}</label>
		<select id="search-method" name="method">
			<option value="">{m.search.noChoice}</option>
			{#each ACQUISITION_METHODS as method (method)}
				<option value={method} selected={method === conditions.method}>{m.method[method]}</option>
			{/each}
		</select>
		<label for="search-use">{m.uses}</label>
		<select id="search-use" name="use">
			<option value="">{m.search.noChoice}</option>
			{#each USES as use (use)}
				<option value={use} selected={use === conditions.use}>{m.use[use]}</option>
			{/each}
		</select>
		<button type="submit">{m.search.submit}</button>
		<details open={more}>
			<summary>{m.search.more}</summary>
			{#each groups.filter((g) => !MAIN.includes(g.kind)) as group (group.kind)}{@render classes(group)}{/each}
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
		</details>
	</form>
{/key}

{#if chosen.length > 0 || conditions.method || conditions.side || conditions.dyed || conditions.use}
	<h2>{m.search.chosen}</h2>
	<ul class="links">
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
	<SearchResults {content} own {pictures} conditional={any} clear={here} hrefOf={(n) => here + searchQuery(conditions, n, content.release) + '#found'} nearHref={(text) => here + searchQuery({ text, categories: [], method: null, ...(conditions.side && { side: conditions.side }) }) + '#found'} {page} />
	{#if content.unnamed > 0}<p class="note">{m.unnamed(content.unnamed)}</p>{/if}
	{#if content.notShown > 0}<p class="note">{m.notShown.names(content.notShown)}</p>{/if}
{/snippet}
{#if content.results.length > 0}
	<RecordNarrow {conditions} {page}>{@render results()}</RecordNarrow>
{:else}
	{@render results()}
{/if}
{#if content.withheld > 0}<p class="note">{m.notListed(content.withheld)}</p>{/if}
</div>
</div>

<style>
	.book {
		display: grid;
		gap: 0 2rem;
	}
	.panel,
	.found {
		min-width: 0;
	}
	details {
		margin-block-start: 0.25rem;
	}
	/* What the reader noted, in one line above the results. */
	.found :global([data-part='narrow']) {
		max-width: none;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
	}
	.found :global([data-part='narrow'] :is(h2, .note)) {
		grid-column: 1 / -1;
	}
	@media (min-width: 60rem) {
		.book {
			grid-template-columns: 17rem minmax(0, 1fr);
		}
	}
</style>
