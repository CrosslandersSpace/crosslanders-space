<!-- No space at the end: a bracket can follow. -->
<script lang="ts">
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import GameText from './GameText.svelte';

	/** What the game calls something that it unlocks. Without a name its number tells it apart. */
	let { name, page }: { name: LabelRef; page: PageContext } = $props();
	const m = $derived(page.m.openings);
	const word = $derived(name.state === 'resolved' ? page.labelOf(name) : null);
</script>

{#if word}<GameText {word} {page} />{:else}<span class="unknown">{'label' in name ? m.unnamed(name.label) : m.unnamedOne}</span>{/if}
