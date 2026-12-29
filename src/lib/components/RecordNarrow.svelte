<script lang="ts">
	import type { Snippet } from 'svelte';
	import { withBack } from '../back.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { searchQuery, type Conditions } from '../search-address.ts';
	import RecordMany from './RecordMany.svelte';
	import RecordRows from './RecordRows.svelte';

	/**
	 * Narrows the results of the search (`children`) by what the reader has noted. The script does it with the list of
	 * all results; without it the results are simply there, and this is not. Its fields are in `RecordNarrowForm`.
	 */
	let { conditions, children, page }: { conditions: Conditions; children: Snippet; page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.narrow);
</script>

<div
	data-records="narrow"
	data-found="/{page.locale}/found{searchQuery(conditions)}"
	data-item="/{page.locale}/{viewById('I02V').path}/"
	data-after={withBack('', page.back)}
	data-tags={page.m.search.categories}
>
	<p data-part="narrow-status" role="status"></p>
	<div data-part="narrowed" hidden>
		<h2 id="narrow-title" data-part="narrow-title">{t.results([])}</h2>
		<p class="note" data-part="narrow-none" hidden>{t.noneNote}</p>
		<RecordRows part="narrow-rows" label="narrow-title" tiles {page} />
	</div>
	<div data-part="every">{@render children()}</div>
	<!-- Below the list that it is about: few need it, and the list comes first. -->
	<RecordMany {page} />
</div>

<style>
	h2 {
		margin-block-start: 0.5rem;
		font-size: 1rem;
	}
</style>
