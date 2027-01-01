<script lang="ts">
	import Whole from '../../../../../lib/components/book/Whole.svelte';
	import { messagesFor } from '../../../../../lib/messages.ts';
	import { pageContext } from '../../../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const page = $derived(pageContext(data.locale, text.messages, data.whole.content.texts));
	const id = $derived(data.whole.content.entity.id);
	const name = $derived(page.nameOf({ type: 'item', id }) ?? `#${id}`);
</script>

<svelte:head><title>{name}</title></svelte:head>
<!-- The book takes the part out of it. For who comes here without the book, it is all there is to read. -->
<main lang={text.language}>
	<h1>{name}</h1>
	<Whole {...data.whole} address={data.address} where={data.where} stars={data.stars} isGesture={data.isGesture} {page} />
</main>
