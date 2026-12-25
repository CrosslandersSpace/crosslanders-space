<script lang="ts">
	import { TAG_ROLES, type Tags, type Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';
	import Matches from './Matches.svelte';

	/** `matches` undefined: the caller has no such list. null: the export does not give it. */
	let { tags, matches, page }: { tags: Tags; matches?: Target[] | null; page: PageContext } =
		$props();
	const labels = $derived((tags ?? []).map((t) => ({ role: t.role, ...page.labelOf(t) })));
</script>

{#each TAG_ROLES as role (role)}
	{#if labels.some((l) => l.role === role)}
		<p>
			{page.m.role[role]}:
			{#each labels.filter((l) => l.role === role) as l, i (i)}
				{i > 0 ? ' / ' : ''}<GameText word={l} {page} />
			{/each}
		</p>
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
