<script lang="ts">
	import { alike } from '../alike.ts';
	import { optionText } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, searchQuery, SONGS, type Conditions } from '../search-address.ts';
	import type { CategoryChoice, SearchContent } from '../server/read-model/item-page.ts';
	import { ACQUISITION_METHODS } from '../contracts/web.ts';
	import GameText from './GameText.svelte';
	import RecordNarrow from './RecordNarrow.svelte';
	import SearchResults from './SearchResults.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, here, page }: { content: SearchContent; here: string; page: PageContext } = $props();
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
	const chosen = $derived(content.categories.filter((c) => conditions.categories.includes(c.key)));
	const any = $derived(
		conditions.text !== '' || conditions.categories.length > 0 || conditions.method !== null || conditions.side !== undefined || conditions.dyed !== undefined || content.tooLong
	);
	/** Their characters say nothing about how a name is read. */
	const byCharacter = $derived(conditions.order === 'name' && /^(ja|zh)/.test(page.locale));
	const without = (change: Partial<Conditions>) => here + searchQuery({ ...conditions, ...change });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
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
		{#each conditions.categories as category (category)}
			<input type="hidden" name="category" value={category} />
		{/each}
		{#if groups.length > 0}
			<label for="search-category">{m.search.category}</label>
			<select id="search-category" name="category" aria-describedby="search-category-note">
				<option value="">{m.search.noChoice}</option>
				{#each groups as group (group.kind)}
					<optgroup label={m.search.kinds[group.kind]}>
						{#each group.choices as { key, word } (key)}
							<option value={key} lang={word?.fallback ?? page.locale}>{word && optionText(word)}</option>
						{/each}
					</optgroup>
				{/each}
			</select>
			<p class="note" id="search-category-note">{m.search.categoryNote} {#if same.size > 0}{m.alikeLabels(same.size)}{/if}</p>
		{/if}
		<label for="search-method">{m.search.method}</label>
		<select id="search-method" name="method">
			<option value="">{m.search.noChoice}</option>
			{#each ACQUISITION_METHODS as method (method)}
				<option value={method} selected={method === conditions.method}>{m.method[method]}</option>
			{/each}
		</select>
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
		<button type="submit">{m.search.submit}</button>
	</form>
{/key}

{#if chosen.length > 0 || conditions.method || conditions.side || conditions.dyed}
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

{#snippet results()}
	<SearchResults {content} own conditional={any} clear={here} hrefOf={(n) => here + searchQuery(conditions, n, content.release) + '#found'} nearHref={(text) => here + searchQuery({ text, categories: [], method: null, ...(conditions.side && { side: conditions.side }) }) + '#found'} {page} />
	{#if content.unnamed > 0}<p class="note">{m.unnamed(content.unnamed)}</p>{/if}
	{#if content.notShown > 0}<p class="note">{m.notShown.names(content.notShown)}</p>{/if}
{/snippet}
{#if content.results.length > 0}
	<RecordNarrow {conditions} {page}>{@render results()}</RecordNarrow>
{:else}
	{@render results()}
{/if}
{#if content.withheld > 0}<p class="note">{m.notListed(content.withheld)}</p>{/if}
