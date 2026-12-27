<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import type { RecordAxis, RecordRef } from '../records/model.ts';
	import RecordScript from './RecordScript.svelte';

	/** What the reader notes about one thing. The script fills it in; the server knows nothing of it. */
	let { of, axes, page }: { of: RecordRef; axes: readonly RecordAxis[]; page: PageContext } = $props();
	const r = $derived(page.m.records);
</script>

<RecordScript />
<details class="card records" data-records="panel" data-type={of.type} data-id={of.id}>
	<summary>{r.title}<span data-part="summary"></span></summary>
	<p data-when="off">{r.off}</p>
	<form data-when="on" data-part="form" aria-label={r.title} autocomplete="off" hidden>
		{#each axes as axis (axis)}
			<fieldset>
				<legend>{r.axes[axis]}</legend>
				{#each [['', r.answer.none], ['yes', r.answer.yes], ['no', r.answer.no]] as [value, words] (value)}
					<label class="choice" for="record-{axis}-{value || 'none'}"><input id="record-{axis}-{value || 'none'}" type="radio" name={axis} {value} />{words}</label>
				{/each}
			</fieldset>
		{/each}
		<label class="choice" for="record-favorite"><input id="record-favorite" type="checkbox" name="favorite" />{r.favorite}</label>
	</form>
	<p data-part="status" role="status"></p>
	<p class="note" data-when="on" hidden>{r.where}</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
	<p class="links" data-when="on" hidden><a href="/{page.locale}/{viewById('I03V').path}#records">{r.toBackup}</a></p>
</details>
