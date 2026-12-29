<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import { TEST_SITE } from '../test-site/mode.ts';
	import { TEST_WORDS } from '../test-site/words.ts';
	import type { WebRelease } from '../contracts/web.ts';
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	/** Order and wording follow the notices of the product specification. `folded`: one line that opens, where the page fills the window. */
	let { m, locale, release, outage, unread = false, untranslated = false, folded = false }: { m: Messages; locale: Locale; release: WebRelease | null; outage: Outage | null; unread?: boolean; untranslated?: boolean; folded?: boolean } = $props();
	const f = $derived(m.footer);
</script>

{#snippet lines()}
	{#if TEST_SITE}<p lang={locale}>{TEST_WORDS[locale].note}</p>{/if}
	<!-- The header has it too, but not where a place fills the window. -->
	{#if untranslated}<p>{m.notTranslated}</p>{/if}
	<dl>
		<!-- No release states when it was made, and there is no page for the history yet. -->
		<div><dt>{f.lastUpdated}</dt><dd>{f.unknown}</dd></div>
		<div><dt>{f.gameVersion}</dt><dd>{release?.gameVersion ?? f.unknown}</dd></div>
		<div><dt>{f.updates}</dt><dd>{f.unknown}</dd></div>
		<div><dt>{f.sources}</dt><dd>{outage || unread ? f.unknown : release ? f.gameFiles : m.sampleData}</dd></div>
	</dl>
	<details>
		<summary>{f.about}</summary>
		<p>{f.aboutText}</p>
	</details>
	<p class="links"><a href={resolve('/[locale]/about', { locale })}>{m.aboutSite.title}</a></p>
	<p class="links"><a href={resolve('/[locale]/rights', { locale })}>{m.rights.title}</a></p>
	{#each f.rights as line (line)}<p>{line}</p>{/each}
{/snippet}

<footer class={{ folded }}>
	{#if folded}<details><summary>{TEST_SITE ? f.about : f.brief}</summary><div>{@render lines()}</div></details>{:else}{@render lines()}{/if}
</footer>
