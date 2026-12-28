<script lang="ts">
	import type { Stills } from '../server/assets/waystation.ts';

	/** The place behind a page. It tells nothing that the page does not say. */
	let { stills }: { stills: Stills } = $props();
	const last = $derived(stills.wide.at(-1));
	const srcset = (files: Stills['wide']) => files.map((s) => `${s.path} ${s.width}w`).join(', ');
</script>

{#if last}
	<picture>
		{#if stills.high.length > 0}<source media="(max-aspect-ratio: 1/1)" srcset={srcset(stills.high)} sizes="max(100vw, 53vh)" />{/if}
		<img class="backdrop" src={last.path} srcset={srcset(stills.wide)} sizes="max(100vw, 195vh)" width={last.width} height={last.height} alt="" decoding="async" />
	</picture>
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
