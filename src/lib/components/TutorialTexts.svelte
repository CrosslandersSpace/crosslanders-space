<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import { messageField, type Input, type WebTutorial } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';

	/** `listed`: in a list, where a step is no heading. `said`: what the list has explained; it is not marked here again. */
	let {
		record,
		listed = false,
		said = null,
		page
	}: { record: WebTutorial; listed?: boolean; said?: Sureness | null; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const steps = $derived(record.texts.value ?? []);

	/** Kinds of input with word for word the same text stand together. */
	const together = (position: number, inputs: Input[]) => {
		const wordsOf = (input: Input) => {
			const at = [record, messageField(input), { kind: 'message', position }] as const;
			const shown = [page.textOf(...at), page.templateOf(...at)];
			// Two texts that cannot be shown are not the same text.
			return shown.every((s) => s === null) ? input : JSON.stringify(shown, (key, value) => (key === 'field' ? undefined : value));
		};
		return inputs
			.filter((input, i) => inputs.findIndex((other) => wordsOf(other) === wordsOf(input)) === i)
			.map((input) => inputs.filter((other) => wordsOf(other) === wordsOf(input)));
	};
</script>

{#if !said}<ClaimState block claim={record.texts} {page} />{/if}
{#each steps as { step, messages } (step)}
	<!-- A single step needs no number. -->
	{#if steps.length > 1 || step > 0}
		{#if listed}<p class="part">{m.step(step + 1)}</p>{:else}<h3>{m.step(step + 1)}</h3>{/if}
	{/if}
	{#each messages as message, n (message.position)}
		{#if messages.length > 1}<p>{m.message(n + 1)}</p>{/if}
		{#if message.inputs.join() === 'default'}
			<RecordText of={record} field={messageField('default')} part={{ kind: 'message', position: message.position }} {page} />
		{:else if message.inputs.length > 0}
			<dl>
				{#each together(message.position, message.inputs) as inputs (inputs[0])}
					<dt>{inputs.map((i) => m.input[i]).join(' / ')}</dt>
					<dd>
						<RecordText of={record} field={messageField(inputs[0]!)} part={{ kind: 'message', position: message.position }} {page} />
					</dd>
				{/each}
			</dl>
		{:else}<p class="unknown">{page.m.gap.not_given}</p>{/if}
	{/each}
{/each}
