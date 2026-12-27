<script lang="ts">
	import { backHref, listOf, type Back } from '../back.ts';
	import type { View } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';

	/** The way to the list: as the reader left it, or the whole list for one who came from elsewhere. */
	let { from, view, page }: { from: Back | null; view: View; page: Pick<PageContext, 'm' | 'locale'> } = $props();
	const m = $derived(page.m);
	const language = $derived(m.tag === 'ja' ? 'ja' : 'en');
	const list = $derived(listOf(view));
	const title = $derived(from ? (from.view?.title[language] ?? m.search.site) : list.title[language]);
	const href = $derived(backHref(from ?? { path: list.path, query: '' }, page.locale));
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by backHref -->
<p class="links"><a {href}>{from ? m.filter.back(title) : m.filter.toList(title)}</a></p>
