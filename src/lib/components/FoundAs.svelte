<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { NameHit } from '../server/read-model/search.ts';

	/** Why something is found although the name on the page does not show it. */
	let { match, page }: { match: NonNullable<NameHit['match']>; page: PageContext } = $props();
	/** Around the name of the language, which is a word of that language. */
	const words = $derived(page.m.search.foundAs('\n').split('\n'));
</script>

<p>
	{words[0]}<span lang={match.locale}>{LOCALE_NAMES[match.locale]}</span>{words[1]}
	<span lang={match.locale}>{match.text}</span>
</p>
