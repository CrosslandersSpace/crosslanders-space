<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { NearName } from '../server/read-model/near.ts';

	/** Names written nearly like a text that finds nothing. `level`: of the heading, one below that of the results. */
	let { names, level = 3, hrefOf, page }: { names: NearName[]; level?: 2 | 3; hrefOf: (text: string) => string; page: PageContext } = $props();
	const m = $derived(page.m);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#if names.length > 0}
	<svelte:element this={`h${level}`} id="near">{m.search.near}</svelte:element>
	<p>{m.search.nearNote}</p>
	<ul class="links" aria-labelledby="near">
		{#each names as { text, locale } (text)}
			<li>
				<a href={hrefOf(text)}><span lang={locale}>{text}</span></a> {#if locale !== page.locale}(<span lang={locale}>{LOCALE_NAMES[locale]}</span>){/if}
			</li>
		{/each}
	</ul>
{/if}
