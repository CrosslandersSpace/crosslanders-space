<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';

	/** `open`: somebody asked for this part of the list, so all of it is in view. */
	let { targets, open = false, about, page }: { targets: Target[]; open?: boolean; /** What they are, if the title of the part does not say it. */ about?: string; page: PageContext } =
		$props();
	const LIMIT = 10;
	/** On a screen of the game what has no name is counted at its end. */
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const missing = targets.filter((t) => t.state !== 'resolved').length;
	// svelte-ignore state_referenced_locally
	const shown = missing > 0 && (missing < targets.length || about !== undefined) && putAside(page.m.namelessLabels(missing, missing < targets.length), about === undefined ? undefined : [about]) ? targets.filter((t) => t.state === 'resolved') : targets;
</script>

{#if shown.length > 0}<ul class="links">
	{#each shown.slice(0, LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
</ul>{/if}
{#if shown.length > LIMIT}
	<details {open}>
		<summary>{page.m.more(shown.length - LIMIT)}</summary>
		<ul class="links">
			{#each shown.slice(LIMIT) as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
	</details>
{/if}
