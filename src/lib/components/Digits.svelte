<script lang="ts">
	import { groupDigits } from '../display.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * Words of the interface with numbers in them. Large numbers are easier to read in groups; a
	 * screen reader gets the number as it is in the data.
	 */
	let { text, page }: { text: string; page: Pick<PageContext, 'm'> } = $props();
</script>

{#each groupDigits(text, page.m.tag) as part, i (i)}{#if part.grouped === null}{part.text}{:else}<span aria-hidden="true"
			>{part.grouped}</span
		><span class="raw">{part.text}</span>{/if}{/each}
