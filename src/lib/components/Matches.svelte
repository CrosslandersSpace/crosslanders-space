<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	let { targets, page }: { targets: Target[]; page: PageContext } = $props();
	const LIMIT = 10;
</script>

<ul class="links">
	{#each targets.slice(0, LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
</ul>
{#if targets.length > LIMIT}
	<details>
		<summary>{page.m.more(targets.length - LIMIT)}</summary>
		<ul class="links">
			{#each targets.slice(LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
	</details>
{/if}
