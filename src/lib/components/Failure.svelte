<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	let { status, outage = null, m }: { status: number; outage?: Outage | null; m: Messages } = $props();
	/** Never the error itself: it may contain internal details. */
	const text = $derived(outage ? m.outage[outage] : status === 404 ? m.notFound : m.failed);
</script>

<svelte:head><title>{status} – {m.site}</title></svelte:head>

<h1>{status}</h1>
<p>{text}</p>
