<script lang="ts">
	import { TAG_ROLES, type Tags, type Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Labels from './Labels.svelte';
	import Matches from './Matches.svelte';

	/**
	 * `matches` undefined: the caller has no such list. null: the export does not give it.
	 * `inline`: goes on in the line of what must meet the condition.
	 */
	let {
		tags,
		matches,
		inline = false,
		page
	}: { tags: Tags; matches?: Target[] | null; inline?: boolean; page: PageContext } = $props();
	const roles = $derived(
		TAG_ROLES.map((role) => ({ role, labels: (tags ?? []).filter((t) => t.role === role) })).filter((r) => r.labels.length > 0)
	);
</script>

{#each roles as { role, labels } (role)}
	{#if inline}
		{` · ${page.m.role[role]}`}: <Labels {labels} conditions {page} />
	{:else}
		<div class="line">{page.m.role[role]}: <Labels {labels} conditions {page} /></div>
	{/if}
{/each}
{#if matches}
	{#if matches.length === 0}
		<p class="unknown">{page.m.noMatches}</p>
	{:else}
		<p>{page.m.matches}</p>
		<Matches targets={matches} {page} />
	{/if}
{/if}
