<script lang="ts">
	import { languageOf, optionText } from '../hints.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, LINK_CHOICES, OPENINGS, QUEST_WAYS, questQuery, type QuestConditions, type UnlockChoice } from '../quest-address.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { QuestListContent } from '../server/read-model/quest-list.ts';
	import Aside from './Aside.svelte';
	import Digits from './Digits.svelte';
	import FoundAs from './FoundAs.svelte';
	import GameText from './GameText.svelte';
	import NearNames from './NearNames.svelte';
	import PageLinks from './PageLinks.svelte';
	import PersonSign from './PersonSign.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `here`: the address of this page without a query. It works as a plain form, without scripts. */
	let { content, here, faces = {}, page }: { content: QuestListContent; here: string; faces?: Record<string, Picture>; page: PageContext } = $props();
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
	const rows = $derived(content.rows.map((row) => ({ ...row, word: page.wordOf(row.ref), face: row.giver.state === 'resolved' ? faces[row.giver.ref.id] : undefined })));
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
	<form id="quest-list" aria-label={m.questMap.filter} action="{here}#found" method="get">
		<label class="raw" for="quest-text">{m.questMap.text}</label>
		<input
			id="quest-text"
			type="search"
			name="q"
			placeholder={m.places.quests.find}
			value={conditions.text}
			maxlength={MAX_TEXT}
			autocomplete="off"
			aria-describedby={content.tooLong ? 'quest-problem' : undefined}
			aria-invalid={content.tooLong ? 'true' : undefined}
		/>
		<button type="submit">{m.questMap.apply}</button>
		<button class="more" type="button" popovertarget="narrow" data-set={any ? '' : undefined}>{m.screen.narrow}</button>
		<a href={here + OPENINGS}>{m.openings.find}</a>
	</form>
	<!-- All else that narrows the list, behind one button. The fields belong to the form above. -->
	<div id="narrow" class="search" popover role="group" aria-label={m.screen.narrow}>
		<label for="quest-by">{m.questMap.by}</label>
		<select form="quest-list" id="quest-by" name="by">
			{#each ways as way (way)}<option value={way} selected={way === conditions.way}>{wayWord(way)}</option>{/each}
		</select>
		<label for="quest-kind">{m.questKind}</label>
		<select form="quest-list" id="quest-kind" name="kind">
			<option value="">{m.questMap.anyKind}</option>
			{#each kinds as { questKind, quests, word } (questKind)}
				<option value={questKind} selected={questKind === conditions.kind} lang={word ? languageOf(word, page.locale) : undefined}
					>{word ? optionText(word) : m.questKinds[questKind]} ({quests})</option
				>
			{/each}
		</select>
		<label for="quest-giver">{m.giver}</label>
		<select form="quest-list" id="quest-giver" name="giver">
			<option value="">{m.questMap.anyGiver}</option>
			{#each givers as { ref, quests, word, twin } (ref.id)}
				<option value={ref.id} selected={ref.id === conditions.giver} lang={languageOf(word, page.locale)}
					>{optionText(word)}{twin ? ` [${ref.id}]` : ''} ({quests})</option
				>
			{/each}
		</select>
		<label for="quest-linked">{m.questMap.linked}</label>
		<select form="quest-list" id="quest-linked" name="linked">
			<option value="">{m.questMap.anyLinked}</option>
			{#each LINK_CHOICES as choice (choice)}
				<option value={choice} selected={choice === conditions.linked}>{m.questMap.linkedTo[choice]}</option>
			{/each}
		</select>
		<label for="quest-goal">{m.questMap.goal}</label>
		<select form="quest-list" id="quest-goal" name="goal">
			<option value="">{m.questMap.anyGoal}</option>
			{#each goals as { goal, quests, word } (goal)}
				<option value={goal} selected={goal === conditions.goal}>{word} ({quests})</option>
			{/each}
		</select>
		{#if content.unlocks.length > 0}
			<label for="quest-unlock">{m.questMap.unlock}</label>
			<select form="quest-list" id="quest-unlock" name="unlock">
				<option value="">{m.questMap.anyUnlock}</option>
				{#each content.unlocks as { unlock, quests } (unlock)}
					<option value={unlock} selected={unlock === conditions.unlock}>{unlockWord(unlock)} ({quests})</option>
				{/each}
			</select>
		{/if}
		<button type="submit" form="quest-list">{m.questMap.apply}</button>
	</div>
{/key}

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
	{#each notes as note (note)}<Aside words={note} />{/each}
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
	<Aside words={m.questMap.inOrder} />
	{#if openGivers}<Aside words={m.questMap.noGiver} />{/if}
	<ul class="quests">
		{#each rows as { giver, face, ...row } (row.ref.id)}
			<li>
				{#if face}<img src={face.path} width={face.width} height={face.height} alt="" loading="lazy" />{:else}<span class="sign"><PersonSign of="quests" /></span>{/if}
				<div>
					<TargetLink target={{ state: 'resolved', ref: row.ref }} {page} />
					{#if isTwin(row.ref)}{m.systems.numberHere(row.ref.id)}{/if}
					{#if row.match}<FoundAs match={row.match} {page} />{/if}
					<small>
						{#if giver.state === 'resolved'}<span class="raw">{m.giver}: </span><GameText word={page.wordOf(giver.ref)} {page} /> · {:else if !openGivers || giver.state !== 'not_given'}{m.giver}: {m.gap[giver.state]} · {/if}<GameText word={page.kindOf(row.questKind)} otherwise={m.questKinds[row.questKind]} {page} />
					</small>
				</div>
			</li>
		{/each}
	</ul>
{/if}
{#if content.unnamed > 0}<Aside words={m.unnamed(content.unnamed)} />{/if}
{#if content.notShown > 0}<Aside words={m.notShown.names(content.notShown)} />{/if}
{#if content.withheld > 0}<Aside words={m.notListed(content.withheld)} />{/if}
{#if any}<p class="links"><a href={here}>{m.search.clear}</a></p>{/if}
<PageLinks paging={content.paging} label={m.search.results} hrefOf={(n) => here + questQuery(conditions, n) + '#found'} {m} />

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	form input {
		box-sizing: border-box;
		min-height: 2.75rem;
		border: 1px solid var(--quiet);
		color: var(--ink);
		background: var(--paper);
		flex: 1 1 12rem;
		max-width: 26rem;
		margin: 0;
		padding-inline: 1rem;
		border-radius: 1.4rem;
	}
	form :is(button, a) {
		display: inline-flex;
		align-items: center;
		width: auto;
		min-height: 2.75rem;
		margin: 0;
		padding-inline: 1.1rem;
		border: 0;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--on-dark);
		background: var(--go);
	}
	form :is(.more, a) {
		color: var(--ink);
		background: var(--button);
	}
	form :is(.more, a):is(:hover, [data-set]) {
		background: var(--chosen);
	}
	[popover]:not(:popover-open) {
		display: none;
	}
	[popover] {
		width: min(26rem, 100% - 1.5rem);
		max-height: 90svh;
		margin: auto;
		padding: 0.75rem 1rem;
		border: 0;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	[popover]::backdrop {
		background: var(--veil);
	}
	#found {
		margin: 0.5rem 0 0.35rem;
		font-size: 1rem;
	}
	.quests {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	.quests li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0;
		padding: 0.35rem 0.6rem;
		border-radius: 0.9rem;
		background: var(--button);
	}
	.quests :is(img, .sign) {
		flex: none;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 50%;
		object-fit: cover;
		object-position: top;
		background: var(--stage);
	}
	.sign {
		display: grid;
		place-items: center;
	}
	/* High enough for a finger. */
	.quests li :global(a) {
		padding-block: 0.3rem;
	}
	.quests small {
		display: block;
		font-size: 0.75rem;
		color: var(--quiet);
	}
</style>
