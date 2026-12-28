<script lang="ts">
	import type { DyeCondition } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What a dye has to be. `together`: the heading says how several belong together. */
	let { conditions, together = false, page }: { conditions: DyeCondition[]; together?: boolean; page: PageContext } = $props();
</script>

<ul>
	{#each conditions as { things, tags }, i (i)}
		<li>
			{#each things as target, j (j)}{j > 0 ? ' / ' : ''}<TargetLink {target} {page} />{/each}
			<Tags {tags} {page} />
			{#if things.length === 0 && tags.length === 0}<span class="unknown">{page.m.unknown}</span>{/if}
		</li>
	{/each}
</ul>
{#if conditions.length > 1 && !together}<p class="note">{page.m.details.severalConditions}</p>{/if}
