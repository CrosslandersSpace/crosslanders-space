<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import RecordOpenLists from './RecordOpenLists.svelte';
	import WordText from './WordText.svelte';

	/**
	 * What the reader has noted as no and, in a list of its own, what nothing is noted about. The second is no list of
	 * what is missing: the site does not know that. `collection`: only of the collection that this stands in, with how
	 * many of its members are left out because their name is not for readers. The page has said all about records before.
	 * A page can have a hundred of these, so what is in them stands there once, in a template of `level`
	 * (`RecordOpenTemplates.svelte`): a browser looks through every field of a page before that can be used.
	 */
	let { collection = null, level = 3, page }: { collection?: { ref: EntityRef; uncounted: number } | null; level?: 3 | 4; page: PageContext } = $props();
	const t = $derived(page.m.records.open);
	const word = $derived(collection && page.wordOf(collection.ref));
	const pathOf = (view: 'I02V' | 'G07') => `/${page.locale}/${viewById(view).path}/`;
</script>

{#if collection}
	<details data-records="collection" data-id={collection.ref.id} data-level={level} data-uncounted={collection.uncounted} data-when="on" hidden>
		<summary>{t.title}{#if word}<span class="raw">: <WordText {word} {page} /></span>{/if}</summary>
	</details>
{:else}
	<details class="card records" data-records="open" data-item={pathOf('I02V')} data-recipe={pathOf('G07')} data-when="on" hidden>
		<summary>{t.title}</summary>
		<p data-part="names" role="status"></p>
		<RecordOpenLists id="open" {level} {page} />
	</details>
{/if}
