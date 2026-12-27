<script lang="ts">
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	type Props = { status: number; outage?: Outage | null; notShown?: boolean; noArticles?: boolean; m: Messages };
	let { status, outage = null, notShown = false, noArticles = false, m }: Props = $props();
	/** Never the error itself: it may contain internal details. */
	const text = $derived(outage ? m.outage[outage] : notShown ? m.notShown.page : noArticles ? m.articles.unreachable : status === 404 ? m.notFound : m.failed);
	const title = $derived(notShown ? m.notShown.title : m.failure[outage || noArticles ? 'noData' : status === 404 ? 'notFound' : 'failed']);
</script>

<svelte:head><title>{title} ({status}) – {m.site}</title></svelte:head>

<h1>{title}</h1>
<p>{text}</p>
<p class="note">{status}</p>
