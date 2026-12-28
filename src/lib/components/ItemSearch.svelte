<script lang="ts">
	import { alike } from '../alike.ts';
	import { optionText } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT, notStated, searchQuery, SONGS, type Conditions } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { CategoryChoice, SearchContent } from '../server/read-model/item-page.ts';
	import { ACQUISITION_METHODS, USES } from '../contracts/web.ts';
	import { FILTERS, iconOf, TOO_MANY } from '../item-icon.ts';
	import ItemIcon from './ItemIcon.svelte';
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
		<button type="submit">{m.search.submit}</button>
		</div>
		{#each kept as category (category)}
			<input type="hidden" name="category" value={category} />
		{/each}
		{#if conditions.kind}<input type="hidden" name="kind" value={conditions.kind} />{/if}
		{#if content.kinds.length > 0}
			<nav aria-label={m.search.type}>
				<ul class="kinds">
					{#each content.kinds as { kind, total } (kind)}
						<!-- Another kind has other conditions. The words and the way stay, and the same one again takes it back. -->
						<li><a href={without({ kind: kind === conditions.kind ? undefined : kind, categories: [] })} aria-current={kind === conditions.kind ? 'true' : undefined}><ItemIcon {kind} />{m.item.kinds[kind]} <small>{total}</small></a></li>
					{/each}
				</ul>
			</nav>
		{/if}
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
		<details open={more}>
			<summary>{m.search.more}</summary>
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
		</details>
	</form>
{/key}
<p class="links"><a href="{here}{SONGS}">{m.songs.list}</a></p>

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
	<SearchResults {content} own {pictures} {icons} conditional={any} clear={here} hrefOf={(n) => here + searchQuery(conditions, n, content.release) + '#found'} nearHref={(text) => here + searchQuery({ text, categories: [], method: null, ...(conditions.side && { side: conditions.side }) }) + '#found'} {page} />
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

<style>
	.panel,
	.found {
		min-width: 0;
	}
	.panel form {
		max-width: none;
	}
	/* The field and its button on one line. */
	.words {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0 0.5rem;
	}
	.words label {
		grid-column: 1 / -1;
	}
	.words button {
		width: auto;
		padding-inline: 1.5rem;
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
	.panel :is(input, select, button) {
		border-radius: 1.4rem;
		padding-inline: 1rem;
	}
	.few,
	details[open] {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
		gap: 0 0.75rem;
	}
	.kinds {
		list-style-type: '';
		padding: 0;
		margin-block: 0.25rem 0.75rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.kinds li {
		margin: 0;
	}
	/* All of them in few rows. */
	@media (max-width: 30rem) {
		.kinds small {
			display: none;
		}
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
	.kinds :global(svg) {
		width: 1.5rem;
		fill: currentColor;
	}
	.few label {
		font-size: 0.875rem;
	}
</style>
