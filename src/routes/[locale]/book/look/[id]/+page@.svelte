<script lang="ts">
	import { resolve } from '$app/paths';
	import ItemLook from '../../../../../lib/components/ItemLook.svelte';
	import { iconOf } from '../../../../../lib/item-icon.ts';
	import { messagesFor } from '../../../../../lib/messages.ts';
	import { pageContext } from '../../../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = $derived(messagesFor(data.locale));
	const page = $derived(pageContext(data.locale, text.messages, data.texts));
	const name = $derived(page.nameOf({ type: 'item', id: data.item.id }) ?? `#${data.item.id}`);
</script>

<svelte:head><title>{name}</title></svelte:head>
<!-- The list of the book takes the thing out of it. For who comes here without the list, it is the picture and a way on. -->
<main lang={text.language}>
	<h1><a href={resolve('/[locale]/[...path]', { locale: data.locale, path: `items/${data.item.id}` })}>{name}</a></h1>
	<div><ItemLook id={data.item.id} kind={iconOf(data.item.kind, data.item.classification.map((c) => c.kind))} picture={data.picture} looks={data.looks} model={data.model} systems={data.item.systems} {page} /></div>
</main>

<style>
	main {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		height: calc(100dvh - var(--above));
		padding: 1rem;
		background: var(--paper);
	}
	h1 {
		margin: 0;
		font-size: 1.4rem;
	}
</style>
