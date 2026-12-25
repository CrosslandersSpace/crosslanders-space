<script lang="ts">
	import { TAG_ROLES, type Tags, type Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** `matches` undefined: the caller has no such list. null: the export does not give it. */
	let { tags, matches, page }: { tags: Tags; matches?: Target[] | null; page: PageContext } =
		$props();
	const LIMIT = 10;
	const labels = $derived((tags ?? []).map((t) => ({ role: t.role, ...page.labelOf(t) })));
</script>

{#each TAG_ROLES as role (role)}
	{#if labels.some((l) => l.role === role)}
		<p>
			{page.m.role[role]}:
			{#each labels.filter((l) => l.role === role) as l, i (i)}
				{i > 0 ? ' / ' : ''}{'text' in l ? l.text : page.m.gap[l.gap]}
				{#if 'text' in l && l.fallback}<small>[{l.fallback}]</small>{/if}
			{/each}
		</p>
	{/if}
{/each}
{#if matches}
	{#if matches.length === 0}
		<p>{page.m.noMatches}</p>
	{:else}
		<p>{page.m.matches}</p>
		<ul class="links">
			{#each matches.slice(0, LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
		{#if matches.length > LIMIT}
			<details>
				<summary>{page.m.more(matches.length - LIMIT)}</summary>
				<ul class="links">
					{#each matches.slice(LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
				</ul>
			</details>
		{/if}
	{/if}
{/if}
