<script lang="ts">
	import { messageField, type WebTutorial } from '../contracts/guidance.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import RecordText from './RecordText.svelte';

	/** `level`: of the heading of a step. */
	let { record, level, page }: { record: WebTutorial; level: 3 | 4; page: PageContext } = $props();
	const m = $derived(page.m.guidance);
	const steps = $derived(record.texts.value ?? []);
</script>

<ClaimState block claim={record.texts} {page} />
{#each steps as { step, messages } (step)}
	<svelte:element this={`h${level}`}>{m.step(step + 1)}</svelte:element>
	{#each messages as message, n (message.position)}
		{#if messages.length > 1}<p>{m.message(n + 1)}</p>{/if}
		{#if message.inputs.length > 0}
			<dl>
				{#each message.inputs as input (input)}
					<dt>{m.input[input]}</dt>
					<dd>
						<RecordText of={record} field={messageField(input)} part={{ kind: 'message', position: message.position }} {page} />
					</dd>
				{/each}
			</dl>
		{:else}<p class="unknown">{page.m.gap.not_given}</p>{/if}
	{/each}
{/each}
