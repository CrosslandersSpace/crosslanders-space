<script lang="ts">
	import { groupDigits } from '../display.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * Words of the interface with numbers in them. Large numbers are easier to read in groups; a
	 * screen reader gets the number as it is in the data.
	 */
	let { text, page }: { text: string; page: Pick<PageContext, 'm'> } = $props();
	const parts = $derived(groupDigits(text, page.m.tag));
</script>

<!-- One element around all of it: in a link that lays out its parts, brackets would stand apart from their number. -->
{#snippet all()}{#each parts as part, i (i)}{#if part.grouped === null}{part.text}{:else}<span aria-hidden="true"
				>{part.grouped}</span
			><span class="raw">{part.text}</span>{/if}{/each}{/snippet}
{#if parts.length > 1}<span>{@render all()}</span>{:else}{@render all()}{/if}
