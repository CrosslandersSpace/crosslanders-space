<script lang="ts">
	import SmallCard from '../../../../lib/components/SmallCard.svelte';
	import { isLocale } from '../../../../lib/contracts/locales.ts';
	import { messagesFor } from '../../../../lib/messages.ts';
	import { pageContext } from '../../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	/** The script takes the card out of this page. Opened by itself it is a card with its links. */
	let { data, params }: PageProps = $props();
	const locale = $derived(isLocale(params.locale) ? params.locale : 'en');
	const page = $derived(pageContext(locale, messagesFor(locale).messages, data.texts));
</script>

<svelte:head><title>{page.wordOf(data.item)?.text ?? page.m.unknown}</title></svelte:head>
<main><SmallCard item={data.item} picture={data.picture} small={data.small} givers={data.givers} faces={data.faces} {page} /></main>
