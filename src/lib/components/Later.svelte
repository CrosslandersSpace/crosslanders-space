<script lang="ts">
	/** Room for the first of a list, which the script brings on a wide window when the list is there. `of`: its address. */
	let { of }: { of: string } = $props();
</script>

<div class="later" data-later={of}></div>

<style>
	/* An empty card, where the first one will lie. */
	.later {
		border-radius: 1.6rem;
		background: color-mix(in srgb, var(--paper) 45%, transparent);
	}
	@media (min-width: 52.01rem) {
		.later {
			grid-area: 1 / 2 / span 2;
		}
	}
	@media (max-width: 52rem) {
		.later {
			display: none;
		}
	}
	@media (scripting: none) {
		.later {
			display: none;
		}
	}
</style>
