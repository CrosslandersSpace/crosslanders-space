<script lang="ts">
	import type { ItemKind } from '../contracts/web.ts';
	import type { ResultGroup } from '../result-groups.ts';
	import ItemIcon from './ItemIcon.svelte';

	/** What kind of record it is. The words beside it, or the heading above it, say it too. `kind`: of an item. */
	let { of, kind = 'other' }: { of: ResultGroup; kind?: ItemKind } = $props();
	const SHAPES: Record<Exclude<ResultGroup, 'item' | 'quest'>, string> = {
		errand: 'M5 3h10l4 4v14H5zm3 7v2h8v-2zm0 4v2h5v-2z',
		character: 'M12 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM3.500 21c0-4.800 3.500-7.500 8.500-7.500s8.500 2.700 8.500 7.500z',
		recipe: 'M4 4c3 0 5.500.600 7 2v14c-1.500-1.200-4-1.800-7-1.800zm16 0c-3 0-5.500.600-7 2v14c1.500-1.200 4-1.800 7-1.800z',
		landmark: 'M12 2.500a7 7 0 0 1 7 7c0 4.600-4.200 8.600-7 12-2.800-3.400-7-7.400-7-12a7 7 0 0 1 7-7zm0 4.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z',
		tournament: 'M7 3h10v2h4v3a4 4 0 0 1-4.500 4A5 5 0 0 1 13 14.900V18h3.500v3h-9v-3H11v-3.100A5 5 0 0 1 7.500 12 4 4 0 0 1 3 8V5h4zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z',
		shared_goal: 'M5 3h2v1.500c4-2 7 2 12 0v9c-5 2-8-2-12 0V21H5z',
		bounty: 'M12 2a2 2 0 0 1 2 2h5v17H5V4h5a2 2 0 0 1 2-2zM8 9v2h8V9zm0 4v2h8v-2z'
	};
</script>

{#if of === 'item' || of === 'quest'}<ItemIcon kind={of === 'quest' ? 'quest' : kind} />{:else}<svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true" data-kind={of}><path fill-rule="evenodd" d={SHAPES[of]} /></svg>{/if}

<style>
	svg {
		fill: var(--line);
	}
</style>
