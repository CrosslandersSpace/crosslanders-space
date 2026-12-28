<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Failure from '../lib/components/Failure.svelte';
	import { MESSAGES } from '../lib/messages.ts';
</script>

<!-- Only for addresses without a known language. The others keep their header and footer. -->
<main>
	<Failure status={page.status} m={MESSAGES.en} />
	<p class="links"><a href={resolve('/')}>{MESSAGES.en.chooseLanguage} / <span lang="ja">{MESSAGES.ja.chooseLanguage}</span></a></p>
	<p class="links"><a href={resolve('/[locale]/rights', { locale: 'en' })}>{MESSAGES.en.rights.title} / <span lang="ja">{MESSAGES.ja.rights.title}</span></a></p>
</main>
