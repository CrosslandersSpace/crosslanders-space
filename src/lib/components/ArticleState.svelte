<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ShownArticle } from '../server/editorial/show.ts';

	/** Which words these are: the original or a translation, and of which revision. */
	let { article, page }: { article: ShownArticle; page: PageContext } = $props();
	const m = $derived(page.m.articles);
</script>

<p class="note">{m.translation[article.translation](LOCALE_NAMES[article.lang])} · {m.revision(article.revision)}</p>
