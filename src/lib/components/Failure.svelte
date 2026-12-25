<script lang="ts">
	import type { Messages } from '../messages.ts';

	let { status, m }: { status: number; m: Messages } = $props();
	/** Never the error itself: it may contain internal details. */
	const text = $derived(status === 404 ? m.notFound : m.failed);
</script>

<svelte:head><title>{status} – {m.site}</title></svelte:head>

<h1>{status}</h1>
<p>{text}</p>
