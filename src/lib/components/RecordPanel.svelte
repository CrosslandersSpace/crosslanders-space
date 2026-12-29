<script lang="ts">
	import { scriptLang } from '../messages-records.ts';
	import type { PageContext } from '../page-context.ts';
	import { viewById } from '../contracts/views.ts';
	import type { RecordAxis, RecordRef } from '../records/model.ts';

	/** What the reader notes about one thing. The script fills it in; the server knows nothing of it. */
	/** `small`: only a button until it is opened. The words are still there for who does not see it. */
	let { of, axes, small = false, page }: { of: RecordRef; axes: readonly RecordAxis[]; small?: boolean; page: PageContext } = $props();
	const r = $derived(page.m.records);
</script>

<details lang={scriptLang(page.locale)} class={['card records', { small }]} data-records="panel" data-type={of.type} data-id={of.id}>
	<summary title={small ? r.title : undefined}>{#if small}<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M6 3h12v18l-6-4.500L6 21zm2.200 2.200v11.400l3.800-2.900 3.800 2.900V5.200z" /></svg>{/if}<span class="words">{r.title}<span data-part="summary"></span></span></summary>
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

<style>
	.small summary {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		list-style: none;
	}
	.small summary::-webkit-details-marker {
		display: none;
	}
	.small:not([open]) summary {
		justify-content: center;
		width: 2.75rem;
		border-radius: 50%;
		background: var(--button);
	}
	.small summary:hover {
		background: var(--chosen);
	}
	.small:not([open]) .words {
		position: absolute;
		clip-path: inset(50%);
	}
	.small svg {
		width: 1.4rem;
		fill: currentColor;
	}
</style>
