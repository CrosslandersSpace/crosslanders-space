<script lang="ts">
	import type { DialogueLine, DialogueOption, ShownDialogueText } from '../contracts/dialogue.ts';
	import type { Step } from '../dialogue.ts';
	import type { PageContext } from '../page-context.ts';
	import DialogueWords from './DialogueWords.svelte';
	import Self from './DialogueSteps.svelte';

	/** `at`: begins every address inside this variant. `names`: the speakers by their place. */
	let {
		steps,
		at,
		said,
		names,
		found,
		together,
		page
	}: {
		steps: Step[];
		at: string;
		said: (ShownDialogueText | null)[];
		names: { text: string; lang: string | undefined }[];
		found: Set<number>;
		together: boolean;
		page: PageContext;
	} = $props();
	const m = $derived(page.m.dialogue);
	const whoSays = ({ speaker }: DialogueLine | DialogueOption) => (speaker === null ? undefined : names[speaker]);
</script>

{#snippet line(own: DialogueLine | DialogueOption, who: ReturnType<typeof whoSays>)}
	<strong class={{ unknown: !who }} lang={who?.lang}>{who?.text ?? m.speakerUnknown}</strong>
	<DialogueWords shown={own.text === null ? null : (said[own.text] ?? null)} found={own.text !== null && found.has(own.text)} {together} {page} />
	{#if own.effect}<span class="note line">{m.effect}</span>{/if}
{/snippet}

<ol class="talk">
	{#each steps as step, i (i)}
		{#if step.kind === 'line'}
			<li class="said" id="{at}-{step.id}">{@render line(step.said, whoSays(step.said))}</li>
		{:else if step.kind === 'choice'}
			<li>
				<p class="part">{m.answers}</p>
				<ul>
					{#each step.options as option (option.id)}
						<li>
							<div class="said" id="{at}-{option.id}">{@render line(option.said, whoSays(option.said))}</div>
							<Self steps={option.next} {at} {said} {names} {found} {together} {page} />
						</li>
					{/each}
				</ul>
			</li>
		{:else if step.kind === 'go'}
			<li class="links"><a href="#{at}-part-{step.part}">{m.goOn(step.part)}</a></li>
		{:else}
			<li class="note">{step.kind === 'end' ? m.end : m.openEnd}</li>
		{/if}
	{/each}
</ol>
