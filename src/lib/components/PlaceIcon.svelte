<script lang="ts">
	import type { PlaceId } from '../waystation/places.ts';

	let { id }: { id: PlaceId } = $props();
	const SHAPES: Record<PlaceId, string> = {
		world: 'M3 4h13v9H9l-4 3.5V13H3zm15 4h3v9h-2v3l-3.6-3H10v-2h8z',
		start: 'M11 3h2v2h6l2.5 2.5L19 10h-6v2h-2v-2H5V5h6zM11 14h2v7h-2z',
		items: 'M4 4c3 0 5.5.6 7 2v14c-1.5-1.2-4-1.8-7-1.8zm16 0c-3 0-5.5.6-7 2v14c1.500-1.200 4-1.800 7-1.800z',
		furniture: 'M12 3 2.500 11h2.700v9h5v-6h3.600v6h5v-9h2.700z',
		fashion: 'M8 3 2.500 6.500 4.500 11 7 10v11h10V10l2.500 1 2-4.500L16 3c-.8 1.600-2.200 2.500-4 2.500S8.800 4.600 8 3z',
		photos: 'M4 6h3.500L9 4h6l1.500 2H20v13H4zm8 2.600a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
		questions: 'M3 3h18v14h-7l-5 5v-5H3zm8 9.500v2h2v-2zm-2.500-5h2c0-2 3-2 3-.3 0 1.300-2.500 1.500-2.500 3.800h2c0-1.500 2.600-1.800 2.600-4 0-3.800-7.100-3.600-7.100.5z',
		songs: 'M9 4l11-2v13.500a3.200 3.200 0 1 1-2-3V7l-7 1.300v9.200a3.200 3.200 0 1 1-2-3z',
		records: 'M6 3h12v18l-6-4.500L6 21z'
	};
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[id]} /></svg>
