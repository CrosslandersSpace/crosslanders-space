<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';
	import { MAX_TEXT, SEARCH_TYPES, type SiteConditions } from '../search-address.ts';

	/**
	 * The form of the common search: a plain form that works without scripts. `compact`: for the header
	 * of every page, without the choice of a type.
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
</script>

<form
	class={compact ? 'search compact' : 'search'}
	role="search"
	aria-label={m.search.site}
	action="{resolve('/[locale]/search', { locale })}#found"
	method="get"
>
	<!-- In the header its words are in the field already; `aria-label` says them where the label is not shown. -->
	<label for="site-search" hidden={compact}>{compact ? m.search.site : m.search.text}</label>
	<input
		id="site-search"
		type="search"
		aria-label={compact ? m.search.site : undefined}
		placeholder={compact ? m.search.site : undefined}
		name="q"
		value={conditions.text}
		maxlength={MAX_TEXT}
		autocomplete="off"
		aria-describedby={tooLong ? 'search-problem' : undefined}
		aria-invalid={tooLong ? 'true' : undefined}
	/>
	{#if !compact}
		<label for="site-search-type">{m.search.type}</label>
		<select id="site-search-type" name="type">
			<option value="">{m.search.allTypes}</option>
			{#each SEARCH_TYPES as type (type)}
				<option value={type} selected={type === conditions.type}>{m.search.typeFilter[type]}</option>
			{/each}
		</select>
	{/if}
	{#if compact}
		<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Zm-1 4.5 5 5" /></svg>
		<!-- Safari gives a pressed button the focus only if it has a `tabindex`: without the focus the field closes before the button is reached. -->
		<button type="submit" tabindex="0">{m.search.submit}</button>
	{:else}
		<button type="submit">{m.search.submit}</button>
	{/if}
</form>
