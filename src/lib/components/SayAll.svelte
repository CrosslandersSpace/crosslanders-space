<script lang="ts">
	import type { Snippet } from 'svelte';
	import { sayAll } from '../doubts.ts';

	/** The place of the details: what is in it says all it knows where it stands. */
	let { children }: { children: Snippet } = $props();
	sayAll();
</script>

{@render children()}
