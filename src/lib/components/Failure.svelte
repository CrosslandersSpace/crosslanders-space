<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	let { status, outage = null, notShown = false, m }: { status: number; outage?: Outage | null; notShown?: boolean; m: Messages } = $props();
	/** Never the error itself: it may contain internal details. */
	const text = $derived(outage ? m.outage[outage] : notShown ? m.notShown.page : status === 404 ? m.notFound : m.failed);
	const title = $derived(notShown ? m.notShown.title : m.failure[outage ? 'noData' : status === 404 ? 'notFound' : 'failed']);
</script>

<svelte:head><title>{title} ({status}) – {m.site}</title></svelte:head>

<h1>{title}</h1>
<p>{text}</p>
<p class="note">{status}</p>
