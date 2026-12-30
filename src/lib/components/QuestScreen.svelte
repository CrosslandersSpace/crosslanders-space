<script lang="ts">
	import type { Snippet } from 'svelte';
	import { dialoguePath } from '../contracts/links.ts';
	import { isQuestLink } from '../contracts/quest-relations.ts';
	import type { EntityRef, WithheldTexts } from '../contracts/web.ts';
	import { aimsAtCondition, aimUnknown, listsTwice, onlyValues, quantityText } from '../display.ts';
	import { shownTemplate } from '../gaps.ts';
	import { aimInHint } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import { conditionsOf, givesSomething } from '../quest-conditions.ts';
	import { seenOf } from '../seen.ts';
	import type { Portrait } from '../server/editorial/stories.ts';
	import type { QuestPage, RelationGroup } from '../server/read-model/read.ts';
	import type { Choice } from '../talk/choices.ts';
	import { say, sayHint } from '../talk/sayings.ts';
	import Aim from './Aim.svelte';
	import Aside from './Aside.svelte';
	import Backlinks from './Backlinks.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameScreen from './GameScreen.svelte';
	import GameTabs from './GameTabs.svelte';
	import GameText from './GameText.svelte';
	import GroupOf from './GroupOf.svelte';
	import HintText from './HintText.svelte';
	import InferredAnswers from './InferredAnswers.svelte';
	import Labels from './Labels.svelte';
	import Mention from './Mention.svelte';
	import Matches from './Matches.svelte';
	import ObjectiveNotes from './ObjectiveNotes.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import PageLinks from './PageLinks.svelte';
	import QuestConnections from './QuestConnections.svelte';
	import QuestionsAbout from './QuestionsAbout.svelte';
	import QuestSpeakers from './QuestSpeakers.svelte';
	import QuestWords from './QuestWords.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import Talk from './Talk.svelte';
	import TalkScripts from './TalkScripts.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';
	import UnlockName from './UnlockName.svelte';

	/**
	 * A quest, as who gives it tells of it: what the game says of it in the bubble, below it what to do, what one gets, what
	 * it is connected with, and the details. `here`, `keep`: as for every record. `mine`: what the reader notes about it.
	 */
	let {
		entity,
		dialogues,
		face = null,
		back,
		title,
		doubts = [],
		here,
		keep = '',
		mine,
		page
	}: { entity: QuestPage & WithheldTexts; dialogues: string[]; face?: Portrait | null; back: { href: string; words: string }; title: string; doubts?: string[]; here: string; keep?: string; mine: Snippet; page: PageContext } = $props();
	const m = $derived(page.m);
	const pictureOf = pictures();
	/** What an objective asks for by a condition, if all that fits stands on this page. */
	const groupOf = (o: QuestPage['objectives'][number]) =>
		aimsAtCondition(o) && o.matches && o.matches.total > 0 && o.matches.total === o.matches.rows.length ? { kind: 'condition' as const, tags: o.targetTags, matches: o.matches.rows, quantity: o.quantity } : null;
	const smallOf = (o: QuestPage['objectives'][number]) =>
		Object.fromEntries((o.matches?.rows ?? []).flatMap((t) => { const p = pictureOf(t); return p && t.state === 'resolved' ? [[t.ref.id, p]] : []; }));
	const q = $derived(m.talk.quest);
	const refOf = ({ type, id }: QuestPage): EntityRef => ({ type, id });
	const name = $derived(page.wordOf(entity));
	const giver = $derived(entity.giver.state === 'resolved' ? page.wordOf(entity.giver.ref) : null);
	const language = $derived(m.tag === 'ja' ? 'ja' : 'en');
	/** What the game says of the quest. Without it there is still something to do. */
	const pieces = $derived.by(() => {
		const template = shownTemplate(page, refOf(entity), 'description');
		const text = page.textOf(entity, 'description');
		if (template) return sayHint(template, page.locale, true);
		if (text) return say(text.text, text.fallback ?? page.locale, { quote: true });
		return say(entity.withheld?.includes('description') ? q.unknown : entity.objectives.length > 0 ? q.nothing : q.little, language);
	});
	const links = $derived.by((): Choice[] => [
		...(dialogues.includes(entity.id) ? [{ href: dialoguePath(entity.id, page.locale), words: m.dialogue.read, small: m.talk.world.spoilers }] : [])
	]);
	const hasGet = $derived(givesSomething(entity));
	/** Another quest that names this one explains nothing of what it gives. */
	const backlinks = $derived(entity.backlinks.filter((b) => !isQuestLink(b.kind)));
	const hasLinks = $derived(conditionsOf(entity).length > 0 || entity.shops.length > 0 || backlinks.length > 0);
	const titlesOf = (parts: [string, boolean][]) => parts.flatMap(([words, applies]) => (applies ? [words] : [])).join(m.search.between);
	/**
	 * What a quest does not show has two reasons, and they never share a sentence: the game files were read and
	 * name none, or this release has no field for it, which says nothing about the quest.
	 */
	const noneInFiles = $derived(
		titlesOf([
					[m.objectives, entity.objectives.length === 0],
					[m.completion, !entity.connections.some((c) => c.kind === 'completion_requires' && c.direction === 'to')],
					[m.rewards, entity.rewards.length === 0],
					[m.people.speakers, entity.speakers?.length === 0]
				])
	);
	const noField = $derived(
		titlesOf([
					[m.questKind, entity.questKind === 'not_given'],
					[m.errandGroup, entity.errandGroup?.state === 'not_given'],
					[m.people.speakers, entity.speakers === undefined],
					[m.details.recipes, entity.recipeUnlocks === undefined],
					[m.openings.quest, entity.opens === undefined],
					[m.recorded.member, entity.memberGate === undefined],
					[m.recorded.special, entity.specialActivity === undefined]
				])
	);
</script>

{#snippet heading(group: RelationGroup<string, unknown>, words: string)}
	<h3 id={group.key}>{words} <Digits text={`(${group.total})`} {page} /></h3>
{/snippet}
{#snippet pages(group: RelationGroup<string, unknown>, words: string)}
	<PageLinks paging={group.paging} label={words} hrefOf={(n) => `${here}?list=${group.key}&page=${n}${keep}#${group.key}`} {m} />
{/snippet}

{#snippet todoSign()}<svg viewBox="0 0 24 24"><path d="M5 3h14v18l-7-4-7 4z" /></svg>{/snippet}
{#snippet getSign()}<svg viewBox="0 0 24 24"><path d="M3 8h18v4H3zM5 13h6v8H5zM13 13h6v8h-6zM8 3l4 4 4-4 2 2-3 3H9L6 5z" /></svg>{/snippet}
{#snippet linksSign()}<svg viewBox="0 0 24 24"><path d="M5 3a3 3 0 1 1-1 5.800V15a3 3 0 1 1 2 0c0-3 3-3 8-3.500V8.800a3 3 0 1 1 2 0V11c0 3-5 2.500-9 3.500A3 3 0 1 1 5 3Z" /></svg>{/snippet}
{#snippet aboutSign()}<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1.200 8v7h2.400v-7zm0-3.500v2.300h2.400V6.500z" /></svg>{/snippet}

{#snippet todo()}
	<h2 class="raw">{m.objectives}</h2>
	<ObjectiveNotes objectives={entity.objectives} hints={entity.objectives.map((o) => page.hintOf(refOf(entity), o))} {page} />
	{#each entity.objectives as o (o.position)}
		<section class="card">
			<h3>{m.stage} {o.stage + 1} – {m.objectiveKind[o.kind]}</h3>
			<HintText quest={entity} objective={o} {page} />
			<!-- "Target: target not confirmed" would say it twice, and so would a target that the hint leads to. -->
			{#if groupOf(o)}<div class="line group">{m.target}: <GroupOf slot={groupOf(o)!} small={smallOf(o)} amount={o.quantity.state === 'given' ? quantityText(o.quantity, m) : ''} {page} />{#if o.quantity.state !== 'given' && !o.required}<span>{m.quantityUnknown}</span>{/if}</div>
			{:else if !onlyValues(o) && !aimInHint(page.hintOf(refOf(entity), o), o)}<div class="line">{#if !aimUnknown(o)}{m.target}:{/if} <Aim objective={o} {page} /></div>{/if}
			<ObjectiveValues objective={o} {page} />
			<SeenAnswers facts={seenOf(entity, ['target_number', 'shown_number'], [o.position])} {page} />
			{#if groupOf(o)}<!-- Its things stand in the group. -->
			{:else if o.matches && o.matches.total > 0}
				<h4 id={o.matches.key}>{m.matches} <Digits text={`(${o.matches.total})`} {page} /></h4>
				<Matches targets={o.matches.rows} open={o.matches.paging.page > 1} {page} />
				{@render pages(o.matches, `${m.stage} ${o.stage + 1} – ${m.objectiveKind[o.kind]}, ${m.matches}`)}
			{:else if o.matches}<p class="unknown">{m.noMatches}</p>{/if}
		</section>
	{/each}
	<QuestionsAbout about={refOf(entity)} {page} />
{/snippet}
{#snippet get()}
	{#if entity.rewards.length > 0}<h2>{m.rewards}</h2>{/if}
	{#each entity.rewards as slots, i (i)}<Things {slots} {page} />{/each}
	{#if entity.rewards.some(listsTwice)}<p class="note">{m.listedTwice}</p>{/if}
	{#if entity.opens?.value}
		<h2>{m.openings.quest}</h2>
		<ClaimState block claim={entity.opens} about={m.openings.quest} {page} />
		<ul>
			{#each entity.opens.value as { as, stage, unlock }, i (i)}
				<li>
					<UnlockName {unlock} {page} />
					{#if as === 'reward'}<p class="note">{m.openings.reward}</p>{:else if stage !== null}<p class="note"><Digits text={`${m.openings.step} ${stage + 1}`} {page} /></p>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if entity.recipeUnlocks}
		<h2>{m.details.recipes}</h2>
		<ClaimState block claim={entity.recipeUnlocks} about={m.details.recipes} {page} />
		<ul>
			{#each entity.recipeUnlocks.value ?? [] as { item, recipe }, i (i)}
				<li>
					<Mention target={item} picture={pictureOf(item)} {page} />
					{#if recipe.state === 'resolved'}– <TargetLink target={recipe} {page} />{:else}(<span class="unknown">{m.details.recipeUnknown}</span>){/if}
					<SeenAnswers facts={seenOf(entity, ['learned_recipe'], [i])} {page} />
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}
{#snippet linked()}
	<QuestConnections quest={entity} {page} />
	<Backlinks entity={{ shops: entity.shops, backlinks }} {pages} {heading} {dialogues} {page} />
{/snippet}
{#snippet details()}
	<ul>
		{#if entity.giver.state === 'resolved'}<li>{m.giver}: <TargetLink target={entity.giver} {page} /></li>{/if}
		<li>{m.questKind}: <GameText word={page.kindOf(entity.questKind)} otherwise={m.questKinds[entity.questKind]} {page} /></li>
		{#if entity.errandGroup && entity.errandGroup.state !== 'not_given'}<li>{m.errandGroup}: <Labels labels={[entity.errandGroup]} {page} /></li>{/if}
		{#if entity.acceptCandidate || seenOf(entity, ['offered', 'offered_right_after']).length > 0}<li>
			{m.acceptance}:
			{#if entity.acceptCandidate}<ClaimState claim={entity.acceptCandidate} about={m.acceptance} {page} />{/if}
			<SeenAnswers facts={seenOf(entity, ['offered', 'offered_right_after'])} {page} />
		</li>{/if}
		{#if entity.repeatWords || entity.statedPeriods?.length}<li>
			{m.repeat}:
			{#if entity.repeatWords}<QuestWords claim={entity.repeatWords} about={m.repeat} {page} />{/if}
			<StatedPeriods periods={entity.statedPeriods} {page} />
		</li>{/if}
		{#if entity.memberGate}
			<li>
				{m.recorded.member}: {entity.memberGate.value ? m.recorded.memberGate[entity.memberGate.value] : ''}
				<ClaimState claim={entity.memberGate} about={m.recorded.member} {page} />
			</li>
		{/if}
		{#if seenOf(entity, ['other_song_counts', 'shown_in_game', 'usable_as_member']).length > 0}<li><SeenAnswers facts={seenOf(entity, ['other_song_counts', 'shown_in_game', 'usable_as_member'])} {page} /></li>{/if}
		{#if entity.specialActivity?.value}
			<li>
				{m.recorded.special}: {m.recorded.specialSaid}
				{#if entity.specialActivity.value.festival}
					{m.recorded.likelyFestival}: <TargetLink target={entity.specialActivity.value.festival} {page} />
					<ClaimState claim={entity.specialActivity} about={m.recorded.special} {page} />
				{:else}
					<!-- What was said is sure. Only what is open is left to say. -->
					<span class="claim" data-state="unknown">{entity.specialActivity.reasons.map((r) => m.systems.reason[r]).join(m.systems.space)}</span>
				{/if}
			</li>
		{/if}
		{#if entity.refreshWords}
			<li>{m.details.refresh}: <span class="unknown">{m.details.refreshOpen}</span> <QuestWords claim={entity.refreshWords} about={m.details.refresh} {page} /></li>
		{/if}
	</ul>
	{#if entity.objectives.length === 0}<QuestionsAbout about={refOf(entity)} {page} />{/if}
	<QuestSpeakers speakers={entity.speakers ?? []} {page} />
	<InferredAnswers facts={entity.inferredFromGame} {page} />
	{@render mine()}
	{#if noneInFiles}<Aside words={m.questMap.noneInFiles(noneInFiles)} />{/if}
	{#if noField}<Aside words={m.questMap.notInRelease(noField)} />{/if}
{/snippet}
{#snippet below()}
	<GameTabs
		label={m.screen.tabs.label}
		tabs={[
			...(entity.objectives.length > 0 ? [{ id: 'todo', word: q.tabs.todo, sign: todoSign, body: todo }] : []),
			...(hasGet ? [{ id: 'get', word: q.tabs.get, sign: getSign, body: get }] : []),
			...(hasLinks ? [{ id: 'links', word: q.tabs.links, sign: linksSign, body: linked }] : []),
			{ id: 'about', word: m.screen.tabs.about, sign: aboutSign, body: details }
		]}
	/>
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} titleIn={name && !name.ours ? (name.fallback ?? page.locale) : undefined} {back}>
	<Talk who={giver?.text ?? q.nobody} whoIn={giver && !giver.ours ? (giver.fallback ?? page.locale) : undefined} heading={name && { words: name.text, lang: name.ours ? undefined : (name.fallback ?? page.locale) }} {pieces} {face} {links} {doubts} {below} {page} />
</GameScreen>

<style>
	.group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
	}
</style>
