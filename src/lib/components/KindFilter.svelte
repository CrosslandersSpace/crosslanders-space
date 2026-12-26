<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { KindList } from '../server/read-model/read.ts';
	import Choices from './Choices.svelte';
	import GameText from './GameText.svelte';

	let {
		lists,
		selected,
		here,
		page
	}: { lists: KindList[]; selected: KindList | null; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const choices = $derived(
		lists.map(({ key, questKind, quests }) => ({
			key,
			word: page.kindOf(questKind),
			otherwise: m.questKinds[questKind],
			count: quests
		}))
	);
</script>

<Choices label={m.byKind} all={m.allQuests} {choices} selected={selected?.key ?? null} {here} {page} />
{#if selected}
	<p>
		{m.questKind}: <GameText word={page.kindOf(selected.questKind)} otherwise={m.questKinds[selected.questKind]} {page} />
	</p>
{/if}
