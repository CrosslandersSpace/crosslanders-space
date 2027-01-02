<script lang="ts">
	import type { Locale } from '../contracts/locales.ts';
	import { REFUSED } from '../messages-refused.ts';
	import type { Messages } from '../messages.ts';

	let { locale, wait, m }: { locale: Locale; wait: number; m: Messages } = $props();
	const { title, text } = $derived(REFUSED[locale]);
</script>

<svelte:head><title>{title} (429) – {m.site}</title></svelte:head>

<h1 lang={locale}>{title}</h1>
<p lang={locale}>{text(wait)}</p>
<p class="note">429</p>
