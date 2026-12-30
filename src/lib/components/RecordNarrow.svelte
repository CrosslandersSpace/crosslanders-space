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
	data-lay={page.m.compare.mark('{name}')}
>
	<p data-part="narrow-status" role="status"></p>
	<div data-part="narrowed" hidden>
		<div class="now"><h2 id="narrow-title" data-part="narrow-title">{t.results([])}</h2><button type="button" data-part="narrow-off">{page.m.search.clear}</button></div>
		<p class="note" data-part="narrow-none" hidden>{t.noneNote}</p>
		<RecordRows part="narrow-rows" label="narrow-title" tiles {page} />
	</div>
	<div data-part="every">{@render children()}</div>
	<!-- Below the list that it is about: few need it, and the list comes first. -->
	<RecordMany {page} />
</div>

<style>
	.now {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
	button {
		min-height: 2.75rem;
		padding: 0 1rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	button:hover {
		background: var(--chosen);
	}
</style>
