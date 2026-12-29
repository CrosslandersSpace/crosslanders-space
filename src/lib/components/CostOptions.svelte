<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import Slots from './Slots.svelte';
	import Things from './Things.svelte';

	/** Alternatives. The numbers of two options never belong together. `pictured`: with the pictures of the things. */
	let { options, pictured = false, page }: { options: Slot[][]; pictured?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.systems);
</script>

{#if options.length > 1}<Aside words={m.optionsNote} />{/if}
{#each options as slots, i (i)}
	{#if options.length > 1}<p>{m.option(i + 1)}</p>{/if}
	{#if pictured}<Things {slots} {page} />{:else}<Slots {slots} {page} />{/if}
{:else}<p class="unknown">{page.m.gap.not_given}</p>{/each}
