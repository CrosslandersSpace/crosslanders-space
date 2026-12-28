<script lang="ts">
	import { languageOf, optionText } from '../hints.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, LINK_CHOICES, mapQuery, OPENINGS, QUEST_WAYS, questQuery, type QuestConditions, type UnlockChoice } from '../quest-address.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { QuestListContent } from '../server/read-model/quest-list.ts';
	import Digits from './Digits.svelte';
	import FoundAs from './FoundAs.svelte';
	import GameText from './GameText.svelte';
	import NearNames from './NearNames.svelte';
	import PageLinks from './PageLinks.svelte';
	import TargetLink from './TargetLink.svelte';
	import WordText from './WordText.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, here, page }: { content: QuestListContent; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	const { conditions } = $derived(content);
	const any = $derived(questQuery(conditions) !== '');
	const without = (change: Partial<QuestConditions>) => here + questQuery({ ...conditions, ...change });
	/** Two people with one name are told apart by their number. */
	const givers = $derived.by(() => {
		const people = content.givers.flatMap((g) => {
			const word = page.wordOf(g.ref);
			return word ? [{ ...g, word }] : [];
		});
		return people
			.map((g) => ({ ...g, twin: people.some((o) => o.ref.id !== g.ref.id && o.word.text === g.word.text) }))
			.sort((a, b) => Number(a.word.nameless ?? false) - Number(b.word.nameless ?? false) || a.word.text.localeCompare(b.word.text, page.locale));
	});
	const goals = $derived(
		content.goals.map((g) => ({ ...g, word: m.objectiveKind[g.goal] })).sort((a, b) => a.word.localeCompare(b.word, page.locale))
	);
	/** That a reward stands for a recipe is not proven. */
	const unlockWord = (unlock: UnlockChoice) => m.questMap.unlocks[unlock] + (unlock === 'recipe' ? ` (${m.systems.mark.candidate})` : '');
	const wayWord = (way: QuestConditions['way']) => m.questMap.ways[way] + (way === 'unlock' ? ` (${m.systems.mark.candidate})` : '');
	const ways = $derived(QUEST_WAYS.filter((way) => way !== 'unlock' || content.unlocks.some((u) => u.unlock === 'recipe')));
	const kinds = $derived(content.kinds.map((k) => ({ ...k, word: page.kindOf(k.questKind) })));
	const rows = $derived(content.rows.map((row) => ({ ...row, word: page.wordOf(row.ref) })));
	/** Several of them do not say who gives them. That is said once, and their lines name no one. */
	const openGivers = $derived(content.rows.filter((r) => r.giver.state === 'not_given').length > 1);
	/** How far the conditions go. */
	const notes = $derived(
		[
			[m.questMap.recipeNote, conditions.unlock === 'recipe' || (conditions.text !== '' && conditions.way === 'unlock')] as const,
			[m.questMap.completionNote, conditions.unlock === 'completion'] as const,
			[m.questMap.peopleNote, conditions.text !== '' && conditions.way === 'goal'] as const,
			[m.questMap.conditionNote, conditions.text !== '' && conditions.way === 'goal_condition'] as const,
			[m.questMap.apartNote, conditions.goal !== null && conditions.text !== '' && conditions.way.startsWith('goal')] as const
		].flatMap(([note, applies]) => (applies ? [note] : []))
	);
	const person = $derived<EntityRef | null>(conditions.giver ? { type: 'character', id: conditions.giver } : null);
	const isTwin = ({ id }: EntityRef) => {
		const name = page.nameOf({ type: 'quest', id });
		return name !== null && content.rows.some((r) => r.ref.id !== id && page.nameOf(r.ref) === name);
	};
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<!-- Made anew for every choice: one that was taken back must not stay in a field. -->
{#key questQuery(conditions)}
	<form class="search" aria-label={m.questMap.filter} action="{here}#found" method="get">
		<label for="quest-kind">{m.questKind}</label>
		<select id="quest-kind" name="kind">
			<option value="">{m.questMap.anyKind}</option>
			{#each kinds as { questKind, quests, word } (questKind)}
				<option value={questKind} selected={questKind === conditions.kind} lang={word ? languageOf(word, page.locale) : undefined}
					>{word ? optionText(word) : m.questKinds[questKind]} ({quests})</option
				>
			{/each}
		</select>
		<label for="quest-giver">{m.giver}</label>
		<select id="quest-giver" name="giver">
			<option value="">{m.questMap.anyGiver}</option>
			{#each givers as { ref, quests, word, twin } (ref.id)}
				<option value={ref.id} selected={ref.id === conditions.giver} lang={languageOf(word, page.locale)}
					>{optionText(word)}{twin ? ` [${ref.id}]` : ''} ({quests})</option
				>
			{/each}
		</select>
		<label for="quest-linked">{m.questMap.linked}</label>
		<select id="quest-linked" name="linked">
			<option value="">{m.questMap.anyLinked}</option>
			{#each LINK_CHOICES as choice (choice)}
				<option value={choice} selected={choice === conditions.linked}>{m.questMap.linkedTo[choice]}</option>
			{/each}
		</select>
		<label for="quest-goal">{m.questMap.goal}</label>
		<select id="quest-goal" name="goal">
			<option value="">{m.questMap.anyGoal}</option>
			{#each goals as { goal, quests, word } (goal)}
				<option value={goal} selected={goal === conditions.goal}>{word} ({quests})</option>
			{/each}
		</select>
		{#if content.unlocks.length > 0}
			<label for="quest-unlock">{m.questMap.unlock}</label>
			<select id="quest-unlock" name="unlock">
				<option value="">{m.questMap.anyUnlock}</option>
				{#each content.unlocks as { unlock, quests } (unlock)}
					<option value={unlock} selected={unlock === conditions.unlock}>{unlockWord(unlock)} ({quests})</option>
				{/each}
			</select>
		{/if}
		<label for="quest-text">{m.questMap.text}</label>
		<input
			id="quest-text"
			type="search"
			name="q"
			value={conditions.text}
			maxlength={MAX_TEXT}
			autocomplete="off"
			aria-describedby={content.tooLong ? 'quest-problem' : undefined}
			aria-invalid={content.tooLong ? 'true' : undefined}
		/>
		<label for="quest-by">{m.questMap.by}</label>
		<select id="quest-by" name="by">
			{#each ways as way (way)}<option value={way} selected={way === conditions.way}>{wayWord(way)}</option>{/each}
		</select>
		<button type="submit">{m.questMap.apply}</button>
	</form>
{/key}
{#if content.groups > 0}
	<p class="links"><a href={here + mapQuery(null)}>{m.questMap.mapOf(content.groups)}</a></p>
{/if}
<p class="links"><a href={here + OPENINGS}>{m.openings.find}</a></p>

{#if any}
	<h2>{m.search.chosen}</h2>
	<ul class="links">
		{#if conditions.kind}
			<li>
				<a href={without({ kind: null })}
					>{m.search.remove}: {m.questKind} – <GameText word={page.kindOf(conditions.kind)} otherwise={m.questKinds[conditions.kind]} {page} /></a
				>
			</li>
		{/if}
		{#if person}
			<li><a href={without({ giver: null })}>{m.search.remove}: {m.giver} – <GameText word={page.wordOf(person)} {page} /></a></li>
		{/if}
		{#if conditions.linked}
			<li><a href={without({ linked: null })}>{m.search.remove}: {m.questMap.linked} – {m.questMap.linkedTo[conditions.linked]}</a></li>
		{/if}
		{#if conditions.goal}
			<li><a href={without({ goal: null })}>{m.search.remove}: {m.questMap.goal} – {m.objectiveKind[conditions.goal]}</a></li>
		{/if}
		{#if conditions.unlock}
			<li><a href={without({ unlock: null })}>{m.search.remove}: {m.questMap.unlock} – {unlockWord(conditions.unlock)}</a></li>
		{/if}
		{#if conditions.text}
			<li><a href={without({ text: '', way: ALL_QUESTS.way })}>{m.search.remove}: {wayWord(conditions.way)} – {conditions.text}</a></li>
		{/if}
	</ul>
	{#each notes as note (note)}<p class="note">{note}</p>{/each}
{/if}

<h2 id="found">{m.search.results}: <Digits text={m.search.count(content.total)} {page} /></h2>
{#if content.ignored}<p>{m.search.ignored}</p>{/if}
{#if content.other}
	<p class="links">
		<a href={without({ way: content.other.way })}>{m.questMap.ways[content.other.way]} (<Digits text={String(content.other.found)} {page} />)</a>
	</p>
{/if}
{#if content.tooLong}
	<p id="quest-problem">{m.search.tooLong(MAX_TEXT)}</p>
{:else if content.total === 0}
	<p>{m.search.nothing}</p>
	<NearNames names={content.near} hrefOf={(text) => here + questQuery({ ...ALL_QUESTS, text, way: conditions.way }) + '#found'} {page} />
{:else}
	<p class="note">{m.questMap.inOrder}</p>
	{#if openGivers}<p class="note">{m.questMap.noGiver}</p>{/if}
	<ul class="results">
		{#each rows as row (row.ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref: row.ref }} {page} />
				{#if isTwin(row.ref)}{m.systems.numberHere(row.ref.id)}{/if}
				{#if row.match}<FoundAs match={row.match} {page} />{/if}
				<p class="note">
					{m.questKind}: <GameText word={page.kindOf(row.questKind)} otherwise={m.questKinds[row.questKind]} {page} />
					{#if !openGivers || row.giver.state !== 'not_given'}· {m.giver}: {#if row.giver.state === 'resolved'}<GameText word={page.wordOf(row.giver.ref)} {page} />{:else}{m.gap[row.giver.state]}{/if}{/if}
				</p>
				{#if row.onMap && row.word}
					<p class="links"><a href={here + mapQuery(row.ref.id)}>{m.questMap.onMap}<span class="raw">: <WordText word={row.word} {page} /></span></a></p>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if content.unnamed > 0}<p class="note">{m.unnamed(content.unnamed)}</p>{/if}
{#if content.notShown > 0}<p class="note">{m.notShown.names(content.notShown)}</p>{/if}
{#if content.withheld > 0}<p class="note">{m.notListed(content.withheld)}</p>{/if}
{#if any}<p class="links"><a href={here}>{m.search.clear}</a></p>{/if}
<PageLinks paging={content.paging} label={m.search.results} hrefOf={(n) => here + questQuery(conditions, n) + '#found'} {m} />
