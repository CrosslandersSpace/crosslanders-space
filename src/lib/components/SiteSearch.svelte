<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';
	import { MAX_TEXT, SEARCH_TYPES, siteQuery, type SiteConditions } from '../search-address.ts';
	import TypeSign from './TypeSign.svelte';

	/**
	 * The form of the common search: a plain form that works without scripts. `compact`: for the header
	 * of every page, without the choice of a kind.
	 */
	let {
		locale,
		m,
		compact = false,
		conditions = { text: '', type: null },
		tooLong = false
	}: {
		locale: Locale;
		m: Messages;
		compact?: boolean;
		conditions?: SiteConditions;
		tooLong?: boolean;
	} = $props();
	const here = $derived(resolve('/[locale]/search', { locale }));
</script>

{#snippet field(words: string)}
	<input
		id="site-search"
		type="search"
		aria-label={compact ? m.search.site : undefined}
		placeholder={words}
		name="q"
		value={conditions.text}
		maxlength={MAX_TEXT}
		autocomplete="off"
		data-answers={compact ? undefined : ''}
		aria-describedby={tooLong ? 'search-problem' : undefined}
		aria-invalid={tooLong ? 'true' : undefined}
	/>
{/snippet}
<form
	class={compact ? 'search compact' : 'search line'}
	role="search"
	aria-label={m.search.site}
	action="{here}#found"
	method="get"
>
	{#if compact}
		<!-- In the header its words are in the field already; `aria-label` says them where the label is not shown. -->
		<label for="site-search" hidden>{m.search.site}</label>
		{@render field(m.search.site)}
		<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Zm-1 4.5 5 5" /></svg>
		<!-- Safari gives a pressed button the focus only if it has a `tabindex`: without the focus the field closes before the button is reached. -->
		<button type="submit" tabindex="0">{m.search.submit}</button>
	{:else}
		<!-- As in the list of the items: the field, and beside it the sign of what is looked for. -->
		<div class="words">
			<label class="raw" for="site-search">{m.search.text}</label>
			{@render field(m.item.bag.search)}
			<button type="submit" aria-label={m.search.submit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z" /></svg></button>
		</div>
		{#if conditions.type}<input type="hidden" name="type" value={conditions.type} />{/if}
		<!-- Behind one button. It works without a script. -->
		<button class="now" type="button" popovertarget="site-kinds" title={m.search.type} data-set={conditions.type ? '' : undefined}><span class="raw">{m.search.type}: {conditions.type ? m.search.typeFilter[conditions.type] : m.item.bag.all}</span>{#if conditions.type}<TypeSign of={conditions.type} />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" /></svg>{/if}</button>
	{/if}
</form>
{#if !compact}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus the query -->
	<nav id="site-kinds" popover aria-label={m.search.type}>
		<ul>
			<li><a href={here + siteQuery({ text: conditions.text, type: null })} aria-current={conditions.type ? undefined : 'true'}>{m.item.bag.all}</a></li>
			{#each SEARCH_TYPES as type (type)}
				<li><a href={here + siteQuery({ text: conditions.text, type })} aria-current={type === conditions.type ? 'true' : undefined}><TypeSign of={type} />{m.search.typeFilter[type]}</a></li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	.line {
		display: flex;
		gap: 0.4rem;
		max-width: 34rem;
	}
	.words {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	.line :is(input, button) {
		margin: 0;
		border-radius: 1.4rem;
	}
	.words input {
		padding-inline: 1rem 2.75rem;
	}
	.words button {
		position: absolute;
		inset: 0 0 0 auto;
		display: grid;
		place-items: center;
		width: 2.75rem;
		padding: 0;
		border: 0;
		background: none;
	}
	.line :global(svg),
	nav :global(svg) {
		width: 1.5rem;
		fill: currentColor;
	}
	.now {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.75rem;
		padding: 0;
		border: 0;
		color: var(--ink);
		cursor: pointer;
	}
	.now:is(:hover, [data-set]) {
		background: var(--chosen);
	}
	nav {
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
	nav::backdrop {
		background: var(--veil);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	li {
		margin: 0;
	}
	a {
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
	a:is([aria-current], :hover) {
		background: var(--chosen);
	}
</style>
