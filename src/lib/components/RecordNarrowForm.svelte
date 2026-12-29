<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import type { PageContext } from '../page-context.ts';

	/** By what the reader has noted the list is narrowed. The list itself is `RecordNarrow`, whose script shows this too. */
	let { page }: { page: PageContext } = $props();
	const r = $derived(page.m.records);
	const AXES = ['owned', 'obtained'] as const;
	const ANSWERS = ['yes', 'no'] as const;
</script>

<form lang={scriptLang(page.locale)} class="search records" data-part="narrow" data-when="on" data-of="narrow" aria-labelledby="narrow-form" aria-describedby="narrow-note" autocomplete="off" hidden>
	<h2 id="narrow-form">{r.narrow.title}</h2>
	{#each AXES as axis (axis)}
		<label for="narrow-{axis}">{r.axes[axis]}</label>
		<select id="narrow-{axis}" data-axis={axis}>
			<option value="">{r.overview.any}</option>
			{#each ANSWERS as answer (answer)}<option value={answer}>{r[answer][axis]}</option>{/each}
			<option value="none">{r.answer.none}</option>
		</select>
	{/each}
	<p class="note" id="narrow-note">{r.narrow.note}</p>
</form>

<style>
	h2 {
		margin-block-start: 0.5rem;
		font-size: 1rem;
	}
</style>
