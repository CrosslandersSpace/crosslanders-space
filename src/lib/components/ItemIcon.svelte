<script lang="ts">
	import type { IconKind } from '../item-icon.ts';

	/** Where there is no picture of a thing. The words beside it say what it is. */
	let { kind }: { kind: IconKind } = $props();
	const SHAPES: Record<IconKind, string> = {
		clothes: 'M8 3 2.500 6.500 4.500 11 7 10v11h10V10l2.500 1 2-4.500L16 3c-.8 1.600-2.200 2.500-4 2.500S8.800 4.600 8 3z',
		furniture: 'M7 3h10v8h1.500a1.500 1.500 0 0 1 1.500 1.500V17h-2v4h-2.200v-4H8.200v4H6v-4H4v-4.500A1.500 1.500 0 0 1 5.500 11H7zm2 2v6h6V5z',
		material: 'M12 2.500 20 8.500 17.500 19 12 21.500 6.500 19 4 8.500zm0 2.700L7.500 8.700 12 11l4.500-2.300z',
		food: 'M4 11h16a8 8 0 0 1-5 7.400V20H9v-1.600A8 8 0 0 1 4 11zm4-8h1.800v5.500H8zm3.200-1H13v6.500h-1.800zm3.200 1h1.800v5.500h-1.800z',
		other: 'M9 3h6l-1.500 4.200C17.500 9 20 12.500 20 16c0 3.500-3 5-8 5s-8-1.500-8-5c0-3.500 2.500-7 6.500-8.800z'
	};
</script>

<svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true" data-kind={kind}><path fill-rule="evenodd" d={SHAPES[kind]} /></svg>

<style>
	svg {
		fill: var(--line);
	}
</style>
