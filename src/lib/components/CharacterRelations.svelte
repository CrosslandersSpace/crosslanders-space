<script lang="ts">
	import type { CharacterLore, LoreRelation } from '../contracts/lore.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Who else is in the quests of a character. Only references: nothing about what they are to each other. */
	let { character, page }: { character: CharacterLore; page: PageContext } = $props();
	const m = $derived(page.m.lore);
	const LIMIT = 10;
	const relations = $derived(character.relations ?? []);
	const nameOf = ({ who }: LoreRelation['others'][number]) => (who.state === 'resolved' ? page.nameOf(who.ref) : null);
	/** Another one in the same list has this name. */
	const isTwin = (other: LoreRelation['others'][number], all: LoreRelation['others']) => {
		const name = nameOf(other);
		return name !== null && all.filter((o) => nameOf(o) === name).length > 1;
	};
</script>

{#snippet list(others: LoreRelation['others'], all: LoreRelation['others'])}
	<ul class="links">
		{#each others as other, i (i)}
			<li>
				<TargetLink target={other.who} {page} />{#if other.who.state === 'resolved' && isTwin(other, all)}{` ${page.m.systems.numberHere(other.who.ref.id)}`}{/if}:
				{#each other.quests as quest, j (j)}{j > 0 ? page.m.search.between : ''}<TargetLink target={quest} {page} />{/each}
			</li>
		{/each}
	</ul>
{/snippet}

{#if relations.length > 0}
	<h2 id="part-relations">{m.relations}</h2>
	<p class="note">{m.relationsNote}</p>
	{#each relations as { kind, others, withoutId, spoiler, unsaid } (kind)}
		<h3>{m.relation[kind]} <Digits text={`(${others.length + withoutId})`} {page} /></h3>
		{#if spoiler && others.length > 0}
			<!-- Its title says what is in it, and the reader decides. -->
			<details>
				<summary>{page.m.listed.mayTell}</summary>
				{@render list(others, others)}
			</details>
		{:else if others.length > 0}{@render list(others.slice(0, LIMIT), others)}{/if}
		{#if !spoiler && others.length > LIMIT}
			<details>
				<summary>{page.m.more(others.length - LIMIT)}</summary>
				{@render list(others.slice(LIMIT), others)}
			</details>
		{/if}
		{#if unsaid}<p class="note">{m.unsaid}</p>{/if}
		{#if withoutId > 0}<p class="unknown">{m.withoutId(withoutId)}</p>{/if}
	{/each}
{/if}
{#if character.lookalike?.value}
	<h3>{m.lookalike}</h3>
	<p class="note">{m.lookalikeNote}</p>
	<ClaimState block claim={character.lookalike} {page} />
	<details>
		<summary>{page.m.listed.mayTell}</summary>
		<ul class="links">{#each character.lookalike.value as quest, i (i)}<li><TargetLink target={quest} {page} /></li>{/each}</ul>
	</details>
{/if}
{#if character.sameName?.value}
	<p><Digits text={m.sameName(character.sameName.value)} {page} /> <ClaimState claim={character.sameName} {page} /></p>
{/if}
