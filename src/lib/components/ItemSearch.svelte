<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, searchQuery, type Conditions } from '../search-address.ts';
	import type { CategoryChoice, SearchContent } from '../server/read-model/item-page.ts';
	import { ACQUISITION_METHODS } from '../contracts/web.ts';
	import GameText from './GameText.svelte';
	import PageLinks from './PageLinks.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, here, page }: { content: SearchContent; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const conditions = $derived(content.conditions);
	const nameOf = (choice: CategoryChoice) => {
		const word = page.labelOf(choice.name);
		return 'text' in word ? word : null;
	};
	const groups = $derived(
		[...Map.groupBy(content.categories, (c) => c.kind)].map(([kind, choices]) => ({
			kind,
			choices: choices
				.map((c) => ({ key: c.key, word: nameOf(c) }))
				.sort((a, b) => (a.word?.text ?? '').localeCompare(b.word?.text ?? '', page.locale))
		}))
	);
	const chosen = $derived(content.categories.filter((c) => conditions.categories.includes(c.key)));
	const any = $derived(
		conditions.text !== '' || conditions.categories.length > 0 || conditions.method !== null || content.tooLong
	);
	const without = (change: Partial<Conditions>) => here + searchQuery({ ...conditions, ...change });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<!-- Made anew for every search: a choice that was taken back must not stay in a field. -->
{#key searchQuery(conditions)}
	<form class="search" role="search" aria-label={m.search.items} action={here} method="get">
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
							<option value={key} lang={word?.fallback ?? page.locale}>{word?.text}</option>
						{/each}
					</optgroup>
				{/each}
			</select>
			<p class="note" id="search-category-note">{m.search.categoryNote}</p>
		{/if}
		<label for="search-method">{m.search.method}</label>
		<select id="search-method" name="method">
			<option value="">{m.search.noChoice}</option>
			{#each ACQUISITION_METHODS as method (method)}
				<option value={method} selected={method === conditions.method}>{m.method[method]}</option>
			{/each}
		</select>
		<button type="submit">{m.search.submit}</button>
	</form>
{/key}

{#if chosen.length > 0 || conditions.method}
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
	</ul>
{/if}

<h2>{m.search.results}{#if !content.tooLong}: {m.search.count(content.total)}{/if}</h2>
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.tooLong}
	<p id="search-problem">{m.search.tooLong(MAX_TEXT)}</p>
{:else if content.total === 0}
	<p>{m.search.nothing}</p>
	{#if any}<p>{m.search.nothingAdvice}</p>{/if}
{:else}
	<ul class="results">
		{#each content.results as result (result.ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref: result.ref }} {page} />
				{#if result.match}
					<p>
						{m.search.foundAs(LOCALE_NAMES[result.match.locale])}
						<span lang={result.match.locale}>{result.match.text}</span>
					</p>
				{/if}
				{#if result.categories.length > 0}
					<ul class="tags note" aria-label={m.search.categories}>
						{#each result.categories as label, i (i)}<li><GameText word={page.labelOf(label)} {page} /></li>{/each}
					</ul>
				{/if}
				{#if result.methods}
					<p class="note">
						{m.search.sameName(result.ref.id)}
						{m.search.method}: {result.methods.map((k) => m.method[k]).join(m.search.between) || m.unknown}
					</p>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if any}<p><a href={here}>{m.search.clear}</a></p>{/if}
{#if content.unnamed > 0}<p>{m.unnamed(content.unnamed)}</p>{/if}
<PageLinks
	paging={content.paging}
	label={m.search.results}
	hrefOf={(n) => here + searchQuery(conditions, n)}
	{m}
/>
