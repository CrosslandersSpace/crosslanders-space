<script lang="ts">
	/** What kind of thing a level brings. The word stands beside it, or at the head of its column. */
	let { of }: { of: 'given' | 'quests' | 'friend' | 'buys' | 'unlocks' } = $props();
	const SHAPES = {
		given: 'M4 8h3.300C5.500 5.500 7 3 9 3c1.500 0 2.500 1.200 3 2.500C12.500 4.200 13.500 3 15 3c2 0 3.500 2.500 1.700 5H20v4h-7V8h-2v4H4zm1 5.500h6V21H5zm8 0h6V21h-6z',
		quests: 'M10.300 3h3.400l-.6 11h-2.200zM12 16a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600z',
		friend: 'M12 20.500C5.500 16 3 12.600 3 9.200 3 6.300 5.100 4.500 7.400 4.500c1.900 0 3.500 1 4.600 2.900 1.100-1.900 2.700-2.900 4.600-2.900C18.900 4.500 21 6.300 21 9.200c0 3.400-2.500 6.800-9 11.300z',
		buys: 'M4 3h16l1.500 6a2.700 2.700 0 0 1-2 2.600V21H4.500v-9.400a2.700 2.700 0 0 1-2-2.600zm3 9v6h10v-6z',
		unlocks: 'M5 3h10l4 4v14H5zm3 6v2h8V9zm0 4v2h8v-2zm0 4v2h5v-2z'
	};
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[of]} /></svg>

<style>
	svg {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		fill: currentColor;
	}
</style>
