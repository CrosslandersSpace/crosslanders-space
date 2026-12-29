<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { clockText } from '../songs/words.ts';

	/** How long a song is, with the sign of a clock. */
	let { seconds, page }: { seconds: number; page: PageContext } = $props();
	const m = $derived(page.m.songs);
</script>

<span class="long" title={m.lengthWord}><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19zm0 2.300a7.200 7.200 0 1 0 0 14.400 7.200 7.200 0 0 0 0-14.400zM10.900 7h2.200v4.500l3.200 1.900-1.100 1.900-4.300-2.600z" /></svg><span class="raw">{m.lengthWord}</span> {clockText(seconds)}</span>

<style>
	.long {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-variant-numeric: tabular-nums;
		color: var(--quiet);
	}
	svg {
		width: 1.1rem;
		fill: currentColor;
	}
</style>
