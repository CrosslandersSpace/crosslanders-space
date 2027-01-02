<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import { putAside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import Mention from './Mention.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `open`: somebody asked for this part of the list, so all of it is in view. */
	let { targets, open = false, about, page }: { targets: Target[]; open?: boolean; /** What they are, if the title of the part does not say it. */ about?: string; page: PageContext } =
		$props();
	const pictureOf = pictures();
	const LIMIT = 10;
	/** On a screen of the game what has no name is counted at its end. */
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const missing = targets.filter((t) => t.state !== 'resolved').length;
	// svelte-ignore state_referenced_locally
	const shown = missing > 0 && (missing < targets.length || about !== undefined) && putAside(page.m.namelessLabels(missing, missing < targets.length), about === undefined ? undefined : [about]) ? targets.filter((t) => t.state === 'resolved') : targets;
</script>

{#snippet list(some: Target[])}
	{#if some.some(pictureOf)}
		<p class="pictures">{#each some as target, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}</p>
	{:else}
		<ul class="links">
			{#each some as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
		</ul>
	{/if}
{/snippet}
{#if shown.length > 0}{@render list(shown.slice(0, LIMIT))}{/if}
{#if shown.length > LIMIT}
	<details {open}>
		<summary>{page.m.more(shown.length - LIMIT)}</summary>
		{@render list(shown.slice(LIMIT))}
	</details>
{/if}

<style>
	.pictures {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		position: relative;
		margin: 0.25rem 0;
	}
	/* The name stands above the row from its beginning. */
	.pictures > :global(a) {
		position: static;
	}
</style>
