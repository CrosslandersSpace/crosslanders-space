<script lang="ts">
	import type { Slot } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import Slots from './Slots.svelte';

	/** Alternatives. The numbers of two options never belong together. */
	let { options, page }: { options: Slot[][]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
</script>

{#if options.length > 1}<Aside words={m.optionsNote} />{/if}
{#each options as slots, i (i)}
	{#if options.length > 1}<p>{m.option(i + 1)}</p>{/if}
	<Slots {slots} {page} />
{:else}<p class="unknown">{page.m.gap.not_given}</p>{/each}
