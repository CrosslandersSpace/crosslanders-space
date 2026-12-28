<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import RecordOpenLists from './RecordOpenLists.svelte';

	/** What the script puts into the part of a collection when it is opened, for each level of headings. */
	let { page }: { page: PageContext } = $props();
	const LEVELS = [3, 4] as const;
</script>

{#each LEVELS as level (level)}
	<template data-open-level={level}><RecordOpenLists id="open-{level}" {level} collection {page} /></template>
{/each}
