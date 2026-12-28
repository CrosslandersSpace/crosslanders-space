<script lang="ts">
	import type { ItemKind } from '../contracts/web.ts';

	/** Where there is no picture of a thing. The words beside it say what it is. */
	let { kind }: { kind: ItemKind } = $props();
	const SHAPES: Record<ItemKind, string> = {
		clothes: 'M8 3 2.500 6.500 4.500 11 7 10v11h10V10l2.500 1 2-4.500L16 3c-.8 1.600-2.200 2.500-4 2.500S8.800 4.600 8 3z',
		furniture: 'M7 3h10v8h1.500a1.500 1.500 0 0 1 1.500 1.500V17h-2v4h-2.200v-4H8.200v4H6v-4H4v-4.500A1.500 1.500 0 0 1 5.500 11H7zm2 2v6h6V5z',
		material: 'M12 2.500 20 8.500 17.500 19 12 21.500 6.500 19 4 8.500zm0 2.700L7.500 8.700 12 11l4.500-2.300z',
		food: 'M4 11h16a8 8 0 0 1-5 7.400V20H9v-1.600A8 8 0 0 1 4 11zm4-8h1.800v5.500H8zm3.200-1H13v6.500h-1.800zm3.200 1h1.800v5.500h-1.800z',
		dye: 'M12 2.500c3.500 4.500 6 7.800 6 11.200A6 6 0 0 1 6 13.700c0-3.400 2.500-6.700 6-11.200zM9 14a3 3 0 0 0 3 3v-1.600A1.400 1.400 0 0 1 10.600 14z',
		building: 'M3 5h8v4H3zm10 0h8v4h-8zM3 11h4v4H3zm6 0h6v4H9zm8 0h4v4h-4zM3 17h8v4H3zm10 0h8v4h-8z',
		tool: 'M14.500 3a5 5 0 0 1 4 1.200L15.500 7.200l1.300 1.300 3-3a5 5 0 0 1-6.300 6.300L6.800 19.500a2 2 0 0 1-2.800-2.800L11.200 9.500A5 5 0 0 1 14.500 3z',
		gift: 'M4 10h7V7.500C8 7.500 6.500 6.500 6.500 5S9 2.500 12 5.500c3-3 5.500-2 5.500-.5S16 7.500 13 7.500V10h7v3H4zm1 4.500h6V21H5zm8 0h6V21h-6z',
		song: 'M9 4l11-2v13.500a3.200 3.200 0 1 1-2-3V7l-7 1.300v9.200a3.200 3.200 0 1 1-2-3z',
		emote: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 8.500h2V11H8zm6 0h2V11h-2zM7 13.500h10a5 5 0 0 1-10 0z',
		travel: 'M12 4C7 4 3.500 7 2 12c2-1.200 4-1.200 5.500 0C9 10.800 11 10.800 12 12c1-1.200 3-1.200 4.500 0 1.500-1.200 3.500-1.200 5.500 0-1.500-5-5-8-10-8zm-1 9.500h2V20h-2z',
		quest: 'M10.300 3h3.400l-.6 11h-2.200zM12 16a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600z',
		other: 'M9 3h6l-1.500 4.200C17.500 9 20 12.500 20 16c0 3.500-3 5-8 5s-8-1.500-8-5c0-3.500 2.500-7 6.500-8.800z'
	};
</script>

<svg class="kind-icon" viewBox="0 0 24 24" aria-hidden="true" data-kind={kind}><path fill-rule="evenodd" d={SHAPES[kind]} /></svg>

<style>
	svg {
		fill: var(--line);
	}
</style>
