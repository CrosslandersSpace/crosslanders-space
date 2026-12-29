<script lang="ts">
	import DyeTiles from '../../../../lib/components/DyeTiles.svelte';
	import { isLocale } from '../../../../lib/contracts/locales.ts';
	import { messagesFor } from '../../../../lib/messages.ts';
	import type { PageProps } from './$types';

	/** The script lays the list beside the model. Opened by itself its links lead to the dyes. */
	let { data, params }: PageProps = $props();
	const locale = $derived(isLocale(params.locale) ? params.locale : 'en');
</script>

<svelte:head><title>{data.name}</title></svelte:head>
<main><h1>{data.name}</h1><DyeTiles places={data.places} {locale} m={messagesFor(locale).messages} /></main>
