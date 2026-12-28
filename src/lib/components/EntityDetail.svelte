<script lang="ts">
	import type { Snippet } from 'svelte';
	import { isQuestLink } from '../contracts/quest-relations.ts';
	import { sameSureness, systemParts } from '../claims.ts';
	import { viewById } from '../contracts/views.ts';
	import { SONGS } from '../search-address.ts';
	import { dialoguePath } from '../contracts/links.ts';
	import type { ItemLinks } from '../contracts/item-links.ts';
	import type { EntityRef, Quantity, Target } from '../contracts/web.ts';
	import { aboutField } from '../gaps.ts';
	import { aimUnknown, countSame, joinRows, listMarks, listsTwice, onlyValues, quantityText, type JoinedRow } from '../display.ts';
	import { aimInHint, languageOf, type Word } from '../hints.ts';
	import { holdersOf, openOf } from '../item-facts.ts';
	import type { PageContext } from '../page-context.ts';
	import { isOfSystem, seenAt, seenOf } from '../seen.ts';
	import type { GivenQuests, ItemPage, PageEntity, RelationGroup } from '../server/read-model/read.ts';
	import Aim from './Aim.svelte';
	import Backlinks from './Backlinks.svelte';
	import CharacterRelations from './CharacterRelations.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Fold from './Fold.svelte';
	import GameText from './GameText.svelte';
	import GiftReactions from './GiftReactions.svelte';
	import GiftXp from './GiftXp.svelte';
	import HintText from './HintText.svelte';
	import InferredAnswers from './InferredAnswers.svelte';
	import ItemLinkList from './ItemLinkList.svelte';
	import ItemMarks from './ItemMarks.svelte';
	import ItemSystems from './ItemSystems.svelte';
	import ItemLimit from './ItemLimit.svelte';
	import ItemTexts from './ItemTexts.svelte';
	import ListsWith from './ListsWith.svelte';
	import Labels from './Labels.svelte';
	import Matches from './Matches.svelte';
	import ObjectiveNotes from './ObjectiveNotes.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import NamingRows from './NamingRows.svelte';
	import OpenedBy from './OpenedBy.svelte';
	import PageLinks from './PageLinks.svelte';
	import PageParts from './PageParts.svelte';
	import RecordText from './RecordText.svelte';
	import QuestConnections from './QuestConnections.svelte';
	import QuestSpeakers from './QuestSpeakers.svelte';
	import QuestWords from './QuestWords.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import SellMenu from './SellMenu.svelte';
	import Slots from './Slots.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';
	import UnlockName from './UnlockName.svelte';

	/**
	 * `here`: the address of this page without a query. `keep`: what its query says besides the list, with `&`.
	 * `levels`: those of a person, with `levelLinks` to them.
	 */
	let {
		entity,
		given,
		here,
		keep = '',
		levels,
		levelLinks = [],
		dialogues,
		page
	}: {
		entity: PageEntity;
		given: GivenQuests | null;
		here: string;
		keep?: string;
		levels?: Snippet;
		levelLinks?: (readonly [id: string, title: string, there: boolean])[];
		/** Of the quests here those whose dialogue can be read. */
		dialogues: string[];
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	/** Something can be said about accepting: named items, or a condition the export describes. */
	const acceptKnown = $derived(
		entity.type === 'character' &&
			entity.giftAccept !== null &&
			(entity.giftAccept.direct.length > 0 || (entity.giftAccept.tags ?? []).length > 0)
	);
	const about = $derived(aboutField(entity, page));
	/** There is one, and no language can show it: that is not the same as none. */
	const withheld = $derived(!about && 'withheld' in entity && entity.withheld?.some((field) => field === 'description' || field === 'bio'));
	/** What the game says about the gifts of a person, in its own words. */
	const giftHint = $derived(
		entity.type !== 'character' ? null
		: page.textOf(entity, 'gift_hint') || page.templateOf(entity, 'gift_hint') ? 'shown'
		: entity.withheld?.includes('gift_hint') ? 'withheld'
		: null
	);
	const hasGifts = $derived(entity.type === 'character' && !!(giftHint || entity.giftAccept || entity.gifts?.length));
	/** In one sentence at the end, instead of a heading for each with the same words below it. */
	const silent = $derived.by(() => {
		const parts: [string, boolean][] = [[m.description, entity.type !== 'recipe' && !about && !withheld]];
		if (entity.type === 'recipe') parts.push([m.station, entity.options.every((o) => o.station.state === 'not_given') && !entity.stations?.some((c) => c.value) && seenOf(entity, ['shown_at_station']).length === 0]);
		else if (entity.type === 'character')
			parts.push([m.givenQuests, given?.total === 0 && given.withheld === 0], [m.gifts, !giftHint && !entity.giftAccept && (entity.gifts ?? []).length === 0], [m.details.giftXp, entity.giftXp === null], [m.people.speaksIn, entity.speakersRead === true && !entity.backlinks.some((b) => b.kind === 'speaker')]);
		return parts.filter(([, empty]) => empty).map(([title]) => title);
	});
	const titlesOf = (parts: [string, boolean][]) => parts.flatMap(([title, applies]) => (applies ? [title] : [])).join(m.search.between);
	/**
	 * What a quest does not show has two reasons, and they never share a sentence: the game files were read and
	 * name none, or this release has no field for it, which says nothing about the quest.
	 */
	const noneInFiles = $derived(
		entity.type === 'quest'
			? titlesOf([
					[m.objectives, entity.objectives.length === 0],
					[m.completion, !entity.connections.some((c) => c.kind === 'completion_requires' && c.direction === 'to')],
					[m.rewards, entity.rewards.length === 0],
					[m.people.speakers, entity.speakers?.length === 0]
				])
			: ''
	);
	const noField = $derived(
		entity.type === 'quest'
			? titlesOf([
					[m.questKind, entity.questKind === 'not_given'],
					[m.errandGroup, entity.errandGroup?.state === 'not_given'],
					[m.questMap.guidance, entity.guideSteps === undefined],
					[m.questMap.days, entity.calendarGuidance === undefined],
					[m.people.speakers, entity.speakers === undefined],
					[m.details.recipes, entity.recipeUnlocks === undefined],
					[m.openings.quest, entity.opens === undefined],
					[m.recorded.member, entity.memberGate === undefined],
					[m.recorded.special, entity.specialActivity === undefined]
				])
			: entity.type === 'character'
				? titlesOf([
							[m.people.speaksIn, !entity.speakersRead],
							[m.lore.nature, entity.nature === undefined],
							[m.lore.relations, entity.relations === undefined]
						])
					: ''
	);
	const refOf = ({ type, id }: PageEntity): EntityRef => ({ type, id });
</script>

{#snippet heading(group: RelationGroup<string, unknown>, title: string)}
	<h3 id={group.key}>{title} <Digits text={`(${group.total})`} {page} /></h3>
{/snippet}
{#snippet pages(group: RelationGroup<string, unknown>, title: string)}
	<PageLinks
		paging={group.paging}
		label={title}
		hrefOf={(n) => `${here}?list=${group.key}&page=${n}${keep}#${group.key}`}
		{m}
	/>
{/snippet}

{#if entity.type === 'recipe'}
	<RecipeOptions recipe={entity} level={2} {page} />
{:else if about}
	<h2>{m.description}</h2>
	<RecordText of={entity} field={about} {page} />
{:else if withheld}
	<h2>{m.description}</h2>
	<p class="unknown">{m.unknown}</p>
{/if}

{#if entity.type === 'quest'}
	<ul>
		<li>{m.questKind}: <GameText word={page.kindOf(entity.questKind)} otherwise={m.questKinds[entity.questKind]} {page} /></li>
		<li>{m.giver}: <TargetLink target={entity.giver} {page} /></li>
		{#if entity.errandGroup && entity.errandGroup.state !== 'not_given'}<li>{m.errandGroup}: <Labels labels={[entity.errandGroup]} {page} /></li>{/if}
		<li>
			{m.acceptance}:
			<span class="unknown">{entity.acceptCondition === 'not_read' ? m.acceptNotRead : m.gap.unknown}</span>
			{#if entity.acceptCandidate}<ClaimState claim={entity.acceptCandidate} {page} />{/if}
			<SeenAnswers facts={seenOf(entity, ['offered', 'offered_right_after'])} {page} />
		</li>
		<li>
			{m.repeat}: <span class="unknown">{m.gap.unknown}</span>
			{#if entity.repeatWords}<QuestWords claim={entity.repeatWords} {page} />{/if}
			<StatedPeriods periods={entity.statedPeriods} {page} />
		</li>
		{#if entity.memberGate}
			<li>
				{m.recorded.member}: {entity.memberGate.value ? m.recorded.memberGate[entity.memberGate.value] : ''}
				<ClaimState claim={entity.memberGate} {page} />
			</li>
		{/if}
		{#if seenOf(entity, ['other_song_counts', 'shown_in_game', 'usable_as_member']).length > 0}<li><SeenAnswers facts={seenOf(entity, ['other_song_counts', 'shown_in_game', 'usable_as_member'])} {page} /></li>{/if}
		{#if entity.specialActivity?.value}
			<li>
				{m.recorded.special}: {m.recorded.specialSaid}
				{#if entity.specialActivity.value.festival}
					{m.recorded.likelyFestival}: <TargetLink target={entity.specialActivity.value.festival} {page} />
					<ClaimState claim={entity.specialActivity} {page} />
				{:else}
					<!-- What was said is sure. Only what is open is left to say. -->
					<span class="claim" data-state="unknown">{entity.specialActivity.reasons.map((r) => m.systems.reason[r]).join(m.systems.space)}</span>
				{/if}
			</li>
		{/if}
		{#if entity.refreshWords}
			<li>{m.details.refresh}: <span class="unknown">{m.details.refreshOpen}</span> <QuestWords claim={entity.refreshWords} {page} /></li>
		{/if}
	</ul>
	{#if entity.objectives.length > 0}<h2>{m.objectives}</h2>{/if}
	<ObjectiveNotes objectives={entity.objectives} hints={entity.objectives.map((o) => page.hintOf(refOf(entity), o))} {page} />
	{#each entity.objectives as o (o.position)}
		<section class="card">
			<h3>{m.stage} {o.stage + 1} – {m.objectiveKind[o.kind]}</h3>
			<HintText quest={entity} objective={o} {page} />
			<!-- "Target: target not confirmed" would say it twice, and so would a target that the hint leads to. -->
			{#if !onlyValues(o) && !aimInHint(page.hintOf(refOf(entity), o), o)}<div class="line">{#if !aimUnknown(o)}{m.target}:{/if} <Aim objective={o} {page} /></div>{/if}
			<ObjectiveValues objective={o} {page} />
			<SeenAnswers facts={seenOf(entity, ['target_number', 'shown_number'], [o.position])} {page} />
			{#if o.matches && o.matches.total > 0}
				<h4 id={o.matches.key}>{m.matches} <Digits text={`(${o.matches.total})`} {page} /></h4>
				<Matches targets={o.matches.rows} open={o.matches.paging.page > 1} {page} />
				{@render pages(o.matches, `${m.stage} ${o.stage + 1} – ${m.objectiveKind[o.kind]}, ${m.matches}`)}
			{:else if o.matches}<p class="unknown">{m.noMatches}</p>{/if}
		</section>
	{/each}
	{#if dialogues.includes(entity.id)}
		<h2>{m.dialogue.title}</h2>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by dialoguePath -->
		<p class="links"><a href={dialoguePath(entity.id, page.locale)}>{m.dialogue.read}</a></p>
		<p class="note">{m.dialogue.readNote}</p>
	{/if}
	<QuestSpeakers speakers={entity.speakers ?? []} {page} />
	<QuestConnections quest={entity} {pages} {heading} {page} />
	{#if entity.rewards.length > 0}<h2>{m.rewards}</h2>{/if}
	{#each entity.rewards as slots, i (i)}<Slots {slots} {page} />{/each}
	{#if entity.rewards.some(listsTwice)}<p class="note">{m.listedTwice}</p>{/if}
	{#if entity.opens?.value}
		<h2>{m.openings.quest}</h2>
		<ClaimState block claim={entity.opens} {page} />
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
		<ClaimState block claim={entity.recipeUnlocks} {page} />
		<ul>
			{#each entity.recipeUnlocks.value ?? [] as { item, recipe }, i (i)}
				<li>
					<TargetLink target={item} {page} />
					{#if recipe.state === 'resolved'}– <TargetLink target={recipe} {page} />{:else}(<span class="unknown">{m.details.recipeUnknown}</span>){/if}
					<SeenAnswers facts={seenOf(entity, ['learned_recipe'], [i])} {page} />
				</li>
			{/each}
		</ul>
	{/if}
{:else if entity.type === 'character'}
	{#if entity.nature}
		<p>
			{m.lore.nature}: {entity.nature.value ? m.lore.natureOf[entity.nature.value] : ''}
			{#if entity.nature.state === 'confirmed_source'}– {m.lore.byText}{:else}<ClaimState claim={entity.nature} {page} />{/if}
		</p>
	{/if}
	<PageParts
		parts={[
			[given?.key ?? '', m.givenQuests, given !== null && given.total + given.withheld > 0],
			['part-opened-by', m.openings.openedBy, !!entity.openedBy?.length],
			['part-gifts', m.gifts, hasGifts],
			['part-gift-words', m.listed.giftReactions, !!entity.giftReactions],
			['part-gift-xp', m.details.giftXp, !!entity.giftXp],
			...levelLinks,
			['part-relations', m.lore.relations, (entity.relations ?? []).length > 0],
			['part-named', m.backlinksTitle, entity.shops.length > 0 || entity.backlinks.some((b) => !isQuestLink(b.kind))]
		]}
		{page}
	/>
	{#if given && given.total + given.withheld > 0}
		<h2 id={given.key}>{m.givenQuests} ({given.total})</h2>
		{#if given.rows.length > 0}
			<NamingRows rows={given.rows.map((ref) => ({ ref }))} open={given.paging.page > 1} {page} />
		{/if}
		{#if given.unnamed > 0}<p class="note">{m.unnamed(given.unnamed)}</p>{/if}
		{#if given.notShown > 0}<p class="note">{m.notShown.names(given.notShown)}</p>{/if}
		{#if given.withheld > 0}<p class="note">{m.notListed(given.withheld)}</p>{/if}
		{@render pages(given, m.givenQuests)}
	{/if}
	{#if entity.openedBy?.length}<OpenedBy claims={entity.openedBy} {page} />{/if}
	{#if hasGifts}<h2 id="part-gifts">{m.gifts}</h2>{/if}
	{#if giftHint}
		<h3>{m.giftHint}</h3>
		{#if giftHint === 'shown'}
			<RecordText of={entity} field="gift_hint" {page} />
			<p class="note">{m.giftHintNote}</p>
		{:else}<p class="unknown">{m.unknown}</p>{/if}
	{/if}
	{#if entity.giftAccept}
		<h3>{m.giftAccept}</h3>
		{#if entity.giftAccept.direct.length > 0}
			<ul class="links">{#each entity.giftAccept.direct as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
		<Tags tags={entity.giftAccept.tags} {page} />
		{#if !acceptKnown}<p class="unknown">{m.unknown}</p>{/if}
		<p class="note">{m.giftAcceptNote}</p>
	{/if}
	{#each entity.gifts ?? [] as rule, i (i)}
		<h3>{m.preference[rule.preference]}</h3>
		{#if rule.direct.length > 0}
			<ul class="links">{#each rule.direct as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
		<Tags tags={rule.tags} {page} />
		{#if rule.conditional}
			<p>{m.meetsCondition}</p>
			<ul class="links">{#each rule.candidates as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
	{/each}
	{#if entity.giftReactions}<h2 id="part-gift-words">{m.listed.giftReactions}</h2><GiftReactions claim={entity.giftReactions} {page} />{/if}
	{#if entity.giftXp}<GiftXp claim={entity.giftXp} {page} />{/if}
	{@render levels?.()}
	<CharacterRelations character={entity} {page} />
{/if}
{#snippet missing()}
	{#if noneInFiles}<p>{m.questMap.noneInFiles(noneInFiles)}</p>{/if}
	{#if noField}<p class="unknown">{m.questMap.notInRelease(noField)}</p>{/if}
	{#if silent.length > 0}<p class="unknown">{m.nothingAbout(silent.join(m.search.between))}</p>{/if}
{/snippet}
{#if entity.type === 'quest' || entity.type === 'recipe'}<InferredAnswers facts={entity.inferredFromGame} {page} />{/if}
<!-- Quests that name this one stand among its connections. -->
{#if 'backlinks' in entity}
	<Backlinks entity={{ shops: entity.shops, backlinks: entity.backlinks.filter((b) => !isQuestLink(b.kind)) }} {pages} {heading} {dialogues} {page} />
{/if}
{@render missing()}
