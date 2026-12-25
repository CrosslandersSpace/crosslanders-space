<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** `open`: somebody asked for this part of the list, so all of it is in view. */
	let { targets, open = false, page }: { targets: Target[]; open?: boolean; page: PageContext } =
		$props();
	const LIMIT = 10;
</script>

<ul class="links">
	{#each targets.slice(0, LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
</ul>
{#if targets.length > LIMIT}
	<details {open}>
		<summary>{page.m.more(targets.length - LIMIT)}</summary>
		<ul class="links">
			{#each targets.slice(LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
	</details>
{/if}
