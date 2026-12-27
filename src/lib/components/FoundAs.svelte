<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { NameHit } from '../server/read-model/search.ts';

	/** Why something is found although the name on the page does not show it. */
	let { match, page }: { match: NonNullable<NameHit['match']>; page: PageContext } = $props();
</script>

<p>
	{page.m.search.foundAs(LOCALE_NAMES[match.locale])}
	<span lang={match.locale}>{match.text}</span>
</p>
