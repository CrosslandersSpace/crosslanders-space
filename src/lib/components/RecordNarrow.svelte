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
	 * all results; without it the results are simply there, and this is not.
	 */
	let { conditions, top, children, page }: { conditions: Conditions; /** What stands above the results, with the place for this form. */ top: Snippet<[Snippet]>; children: Snippet; page: PageContext } = $props();
	const r = $derived(page.m.records);
	const t = $derived(r.narrow);
	const AXES = ['owned', 'obtained'] as const;
	const ANSWERS = ['yes', 'no'] as const;
</script>

<div
	data-records="narrow"
	data-found="/{page.locale}/found{searchQuery(conditions)}"
	data-item="/{page.locale}/{viewById('I02V').path}/"
	data-after={withBack('', page.back)}
	data-tags={page.m.search.categories}
>
{#snippet own()}
	<form class="search records" data-part="narrow" data-when="on" aria-labelledby="narrow-form" aria-describedby="narrow-note" autocomplete="off" hidden>
		<h2 id="narrow-form">{t.title}</h2>
		{#each AXES as axis (axis)}
			<label for="narrow-{axis}">{r.axes[axis]}</label>
			<select id="narrow-{axis}" data-axis={axis}>
				<option value="">{r.overview.any}</option>
				{#each ANSWERS as answer (answer)}<option value={answer}>{r[answer][axis]}</option>{/each}
				<option value="none">{r.answer.none}</option>
			</select>
		{/each}
		<p class="note" id="narrow-note">{t.note}</p>
	</form>
{/snippet}
{@render top(own)}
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
