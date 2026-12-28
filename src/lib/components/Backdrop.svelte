<script lang="ts">
	import type { StillFile } from '../server/assets/waystation.ts';

	/** The place behind a page. It tells nothing that the page does not say. */
	let { stills }: { stills: StillFile[] } = $props();
	const last = $derived(stills.at(-1));
</script>

{#if last}
	<img class="backdrop" src={last.path} srcset={stills.map((s) => `${s.path} ${s.width}w`).join(', ')} sizes="max(100vw, 178vh)" width={last.width} height={last.height} alt="" decoding="async" />
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	@media print {
		.backdrop {
			display: none;
		}
	}
</style>
