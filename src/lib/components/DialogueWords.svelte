<script lang="ts">
	import type { ShownDialogueText } from '../contracts/dialogue.ts';
	import type { PageContext } from '../page-context.ts';
	import ShownIn from './ShownIn.svelte';

	/** One original text. What stands for something else in it is in the language of the interface. `marked`: its language is said elsewhere. */
	let { shown, found = false, together = false, page }: { shown: ShownDialogueText | null; found?: boolean; together?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.dialogue);
	const pieces = $derived(shown === null ? [] : typeof shown.text === 'string' ? [shown.text] : shown.text);
	const MARKS = { player_name: 'playerName', button: 'button', picture: 'picture', gap: 'gap' } as const;
</script>

{#snippet words()}{#each pieces as piece, i (i)}{#if typeof piece === 'string'}{piece}{:else if piece.is === 'player_forms'}{piece.forms.join('/')}{:else}<span
				class="unknown"
				lang={page.m.tag}>[{m[MARKS[piece.is]]}]</span
			>{/if}{/each}{/snippet}
{#if shown === null}
	<span class="unknown">{m.noText}</span>
{:else}
	<span class="template" lang={shown.fallback ?? page.locale}>{#if found}<mark>{@render words()}</mark>{:else}{@render words()}{/if}</span>{#if !together}<ShownIn languages={[shown.fallback]} {page} />{/if}
{/if}
