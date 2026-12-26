<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	let { status, outage = null, m }: { status: number; outage?: Outage | null; m: Messages } = $props();
	/** Never the error itself: it may contain internal details. */
	const text = $derived(outage ? m.outage[outage] : status === 404 ? m.notFound : m.failed);
	const title = $derived(m.failure[outage ? 'noData' : status === 404 ? 'notFound' : 'failed']);
</script>

<svelte:head><title>{title} ({status}) – {m.site}</title></svelte:head>

<h1>{title}</h1>
<p>{text}</p>
<p class="note">{status}</p>
