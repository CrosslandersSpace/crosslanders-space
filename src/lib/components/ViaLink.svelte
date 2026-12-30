<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** Where a way comes from. Levels without a name for all of them can have one each: then it is the one of the level. */
	let { via, level, page }: { via: Target; level: number | null; page: PageContext } = $props();
	const ref = $derived(via.state === 'resolved' && via.ref.type === 'progression' ? via.ref : null);
	const word = $derived(ref && level !== null && page.wordOf(ref)?.nameless ? page.textOf(ref, 'name', { kind: 'level', position: level }) : null);
	const href = $derived(ref && page.pathOf(ref));
</script>

{#if word && href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
	<a {href}><WordText {word} {page} /></a>
{:else if word}<WordText {word} {page} />{:else}<TargetLink target={via} {page} />{/if}
