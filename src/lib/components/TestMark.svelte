<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import { RIGHTS_NAME } from '../messages-rights.ts';
	import { TEST_WORDS } from '../test-site/words.ts';

	let { locale }: { locale: Locale } = $props();
	const words = $derived(TEST_WORDS[locale]);
</script>

<!-- Before everything else, also for who only hears the page. -->
<aside class="test-mark" lang={locale} aria-label={words.mark}><p><strong>{words.mark}</strong> <span>{words.brief}</span> <a href={resolve('/[locale]/rights', { locale })}>{RIGHTS_NAME[locale]}</a></p></aside>
