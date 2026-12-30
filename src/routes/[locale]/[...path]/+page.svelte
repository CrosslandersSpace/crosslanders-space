<script lang="ts">
	import { resolve } from '$app/paths';
	import { page as address } from '$app/state';
	import Aside from '../../../lib/components/Aside.svelte';
	import BackLink from '../../../lib/components/BackLink.svelte';
	import CollectionScreen from '../../../lib/components/CollectionScreen.svelte';
	import Errands from '../../../lib/components/Errands.svelte';
	import EntityDetail from '../../../lib/components/EntityDetail.svelte';
	import GoalRecord from '../../../lib/components/GoalRecord.svelte';
	import Guide from '../../../lib/components/Guide.svelte';
	import World from '../../../lib/components/World.svelte';
	import GuildBeacon from '../../../lib/components/GuildBeacon.svelte';
	import ListScreen from '../../../lib/components/ListScreen.svelte';
	import MerchantScreen from '../../../lib/components/MerchantScreen.svelte';
	import GuidanceRecord from '../../../lib/components/GuidanceRecord.svelte';
	import ItemScreen from '../../../lib/components/ItemScreen.svelte';
	import ListFilter from '../../../lib/components/ListFilter.svelte';
	import FashionPlace from '../../../lib/components/FashionPlace.svelte';
	import OutfitView from '../../../lib/components/OutfitView.svelte';
	import MoodBoard from '../../../lib/components/MoodBoard.svelte';
	import OpeningsList from '../../../lib/components/OpeningsList.svelte';
	import PageLinks from '../../../lib/components/PageLinks.svelte';
	import PhotoBoard from '../../../lib/components/PhotoBoard.svelte';
	import PeopleScreen from '../../../lib/components/PeopleScreen.svelte';
	import PersonScreen from '../../../lib/components/PersonScreen.svelte';
	import FestivalCards from '../../../lib/components/FestivalCards.svelte';
	import HouseLevels from '../../../lib/components/HouseLevels.svelte';
	import RecipeTiles from '../../../lib/components/RecipeTiles.svelte';
	import ProgressionList from '../../../lib/components/ProgressionList.svelte';
	import Questions from '../../../lib/components/Questions.svelte';
	import QuestList from '../../../lib/components/QuestList.svelte';
	import QuestScreen from '../../../lib/components/QuestScreen.svelte';
	import RecordBackup from '../../../lib/components/RecordBackup.svelte';
	import RecordPanel from '../../../lib/components/RecordPanel.svelte';
	import RecordScript from '../../../lib/components/RecordScript.svelte';
	import RelatedPages from '../../../lib/components/RelatedPages.svelte';
	import SectionList from '../../../lib/components/SectionList.svelte';
	import TargetLink from '../../../lib/components/TargetLink.svelte';
	import Themes from '../../../lib/components/Themes.svelte';
	import WordText from '../../../lib/components/WordText.svelte';
	import { backTo, readBack, wayBack } from '../../../lib/back.ts';
	import { axesFor, isRecordType } from '../../../lib/records/model.ts';
	import { filterQuery } from '../../../lib/filters.ts';
	import { OPENINGS, questQuery } from '../../../lib/quest-address.ts';
	import { searchQuery, SONGS } from '../../../lib/search-address.ts';
	import { TALK } from '../../../lib/waystation/talk.ts';
	import { isGuidance } from '../../../lib/contracts/guidance.ts';
	import { isGoal } from '../../../lib/contracts/listed.ts';
	import { progressionAnchor } from '../../../lib/contracts/links.ts';
	import { setGivers } from '../../../lib/givers.ts';
	import { setPictures } from '../../../lib/pictured.ts';
	import { hasGaps, levelTexts, textsShown } from '../../../lib/gaps.ts';
	import { inLanguage } from '../../../lib/languages/mark.ts';
	import { said } from '../../../lib/languages/plaza.ts';
	import { messagesFor } from '../../../lib/messages.ts';
	import { pageContext } from '../../../lib/page-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	setPictures(() => data.small);
	/** A screen that knows who gives what says it again. */
	setGivers(() => ({ givers: {}, faces: data.faces }));
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const content = $derived(data.content);
	/** The title is read out after every step, so it says when another page of a list has opened. */
	const number = $derived(Number(address.url.searchParams.get('page') ?? 1));
	/** The chosen currency or part of the view, which stays in the address while turning pages. */
	const list = $derived(
		content.kind === 'section'
			? content.section
			: content.kind === 'merchants' && content.selected
				? content.selected.key
				: null
	);
	const filter = $derived('filter' in content ? content.filter : null);
	const queryOf = (n: number) => {
		if (content.kind === 'search') return searchQuery(content.conditions, n, content.release);
		if (content.kind === 'quests') return questQuery(content.conditions, n);
		if (content.kind === 'openings') return OPENINGS;
		if (content.kind === 'songs') return SONGS;
		return filterQuery(list, { text: filter?.text ?? '', way: filter?.way ?? null, marks: filter?.chosen.map((k) => k.key) ?? [] }, n);
	};
	/** What the reader can note something about here. */
	const noted = $derived(content.kind === 'entity' && isRecordType(content.entity.type) ? { type: content.entity.type, id: content.entity.id } : null);
	const emote = $derived(content.kind === 'entity' && content.entity.type === 'item' && content.entity.systems?.emote !== undefined);
	/** The screen of what the reader has. */
	const sets = $derived(content.kind === 'records' && data.view.id === 'I03V' ? { records: content.records.filter((r) => r.type === 'collection'), paging: content.paging } : null);
	const recipes = $derived(content.kind === 'records' ? content.records.filter((r) => r.type === 'recipe') : []);
	const levelLists = $derived(content.kind === 'records' ? content.records.filter((r) => r.type === 'progression') : []);
	const from = $derived(readBack(address.url.searchParams));
	const levelLinks = $derived(
		content.kind !== 'entity' ? [] : content.progressions.slice(0, 1).map((p) => [progressionAnchor(p.id), m.progression, true] as const)
	);
	const entityPage = $derived(content.kind === 'entity' || content.kind === 'not_connected');
	const back = $derived(entityPage ? '' : backTo(data.view.path, queryOf(number)));
	const page = $derived(
		pageContext(
			data.locale,
			m,
			content.kind === 'not_connected' ? { texts: [], templates: [], labels: [], kinds: [], errands: [], products: [], places: [], withheld: [], notShown: { names: [], texts: false } } : content.texts,
			back,
			from && content.kind === 'entity' && content.entity.type === 'quest' ? from.path + from.query : ''
		)
	);
	const keep = $derived(from ? `&${new URLSearchParams({ from: from.path + from.query })}` : '');
	/** The screen of the items: the list alone, or an item beside it. */
	const items = $derived(
		content.kind === 'search' || content.kind === 'songs' ? { list: content, itemPage: page }
		: content.kind === 'entity' && content.entity.type === 'item' && data.beside ? { list: data.beside, content: { ...content, entity: content.entity }, itemPage: page }
		: null
	);
	const quest = $derived(content.kind === 'entity' && content.entity.type === 'quest' ? { ...content, entity: content.entity } : null);
	/** The screen of a person. */
	const persons = $derived(content.kind === 'entity' && content.entity.type === 'character' && data.person && data.people ? { entity: content.entity, person: data.person, people: data.people.people, personPage: pageContext(data.locale, m, data.person.texts, back), peoplePage: pageContext(data.locale, m, data.people.texts) } : null);
	const here = $derived(
		resolve('/[locale]/[...path]', { locale: data.locale, path: address.params.path! })
	);
	const part = $derived(
		(content.kind === 'section' ? `: ${m.systems.sections[content.section]}` : '') +
			(content.kind === 'guide' && content.at.ask !== null ? `: ${said(TALK.start.asks!.find((a) => a.id === content.at.ask)!.ask, data.locale)}` : '') +
			(content.kind === 'world' && content.article ? `: ${inLanguage(content.article.title, content.article.lang)}` : '') +
			(content.kind === 'world' && content.story ? `: ${(content.story.of && page.spokenOf(content.story.of)) ?? m.stories.main}` : '') +
			(content.kind === 'questions' && content.place.ask !== null ? `: ${content.topics.flatMap((t) => t.questions).filter((q) => q.id === content.place.ask).map((q) => inLanguage(q.title, q.lang)).join('')}` : '') +
			(content.kind === 'questions' && content.place.topic ? `: ${m.questions.topic[content.place.topic]}` : '') +
			(content.kind === 'questions' && content.place.text ? `: ${content.place.text}` : '') +
			(content.kind === 'openings' ? `: ${m.openings.title}` : '') +
			(content.kind === 'search' && content.conditions.text ? `: ${content.conditions.text}` : '') +
			(content.kind === 'quests' && content.conditions.text ? `: ${content.conditions.text}` : '') +
			(content.kind === 'quests' && !content.tooLong && questQuery(content.conditions) !== '' ? ` (${m.search.count(content.total)})` : '') +
			(filter?.text ? `: ${filter.text}` : '') +
			(filter?.active && !filter.tooLong ? ` (${m.search.count(filter.found)})` : '') +
			(content.kind === 'search' && !content.tooLong ? ` (${m.search.count(content.total)})` : '') +
			(number > 1 ? ` – ${m.pageNumber(number)}` : '')
	);
	const viewTitle = $derived(content.kind === 'songs' ? m.songs.list : content.kind === 'questions' ? m.questions.title : data.compared ? m.compare.title : said(data.view.title, data.locale));
	const word = $derived(content.kind === 'entity' ? page.wordOf(content.entity) : null);
	const title = $derived(word ? word.text : content.kind === 'entity' ? m.unknown : data.fashion ? m.fashion.title : viewTitle);
</script>

<!-- On the page of a person the levels stand before what other pages say. -->
{#snippet levels()}
	{#if content.kind === 'entity'}<ProgressionList progressions={content.progressions} {page} />{/if}
{/snippet}
{#if noted || data.view.id === 'I03V' || data.view.id === 'I04V' || (content.kind === 'search' && content.results.length > 0)}<RecordScript locale={data.locale} />{/if}
<!-- An item has it beside its picture. -->
{#snippet heading()}<h1>{#if word}<WordText {word} {page} />{:else}{title}{/if}</h1>{/snippet}
<!-- What a list of names leaves out. -->
{#snippet left()}{#if content.kind === 'links'}
	{#if content.unnamed > 0}<p class="note">{m.unnamed(content.unnamed)}</p>{/if}
	{#if content.notShown > 0}<p class="note">{m.notShown.names(content.notShown)}</p>{/if}
	{#if content.withheld > 0}<p class="note">{m.notListed(content.withheld)}</p>{/if}
{/if}{/snippet}
<svelte:head><title>{title}{part} – {m.site}</title></svelte:head>

<article data-view={data.view.id}>
	{#if !data.fashion && !items && !sets && !data.people && !quest && !['world', 'questions', 'guide', 'merchants', 'quests', 'openings', 'section', 'errands', 'records', 'links'].includes(content.kind) && data.view.id !== 'A01'}{@render heading()}{/if}
	{#if data.fashion}
		<FashionPlace sample={!data.release} {page} />
	{:else if items}
		<ItemScreen
			{...items}
			listPictures={data.listPictures}
			compared={data.compared}
			pictures={data.pictures}
			{heading}
			picture={items.content ? (data.pictures[items.content.entity.id] ?? null) : null}
			looks={data.looks}
			small={data.small}
			faces={data.faces}
			model={data.model}
			shownOn={data.shownOn?.name ?? null}
			hearable={data.hearable}
			allHearable={data.allHearable}
			songsSample={data.assetsSample}
			dialogues={data.dialogues}
			goes={data.goes}
			sample={!data.release}
			{here}
			{keep}
			{from}
			{page}
		/>
	{:else if quest}
		<QuestScreen
			entity={quest.entity}
			dialogues={data.dialogues}
			face={data.giverFace}
			title={title}
			back={wayBack(from, data.view, page)}
			doubts={[
				...(data.release ? [] : [m.sampleData]),
				...(quest.texts.notShown.texts ? [m.notShown.texts] : []),
				...(word?.gap || hasGaps(page, [...textsShown(quest.entity, false, page), ...levelTexts(quest.progressions)]) ? [m.systems.template] : [])
			]}
			{here}
			{keep}
			{page}
		>
			{#snippet mine()}{#if noted}<RecordPanel of={noted} axes={axesFor(noted.type, emote)} {page} />{/if}{/snippet}
		</QuestScreen>
	{:else if persons && content.kind === 'entity'}
		{#snippet more()}
			{#if word?.gap || hasGaps(page, [...textsShown(persons.entity, false, page), ...levelTexts(content.progressions)])}<Aside words={m.systems.template} />{/if}
			{#if noted}<RecordPanel of={noted} axes={axesFor(noted.type, emote)} {page} />{/if}
			{#if content.texts.notShown.texts}<p class="note">{m.notShown.texts}</p>{/if}
			<EntityDetail entity={persons.entity} dialogues={data.dialogues} given={content.given} {here} {keep} {levels} {levelLinks} {page} />
		{/snippet}
		<PersonScreen {...persons} portraits={data.faces} small={data.small} sample={!data.release} {heading} {more} {from} {page} />
	{:else if content.kind === 'links' && data.people}
		{#snippet narrow()}{#if filter}<ListFilter {filter} {list} {here} open={m.person.find} {page} />{/if}{/snippet}
		{#snippet end()}{@render left()}<PageLinks paging={content.paging} label={title} hrefOf={(n) => here + queryOf(n) + (filter?.active ? '#found' : '')} {m} />{/snippet}
		<PeopleScreen refs={content.refs} friends={data.people.people} portraits={data.faces} first={!filter?.active && content.paging.page === 1} filter={narrow} {end} {heading} sample={!data.release} peoplePage={pageContext(data.locale, m, data.people.texts)} {page} />
	{:else if sets}
		{#snippet others()}<PageLinks paging={sets.paging} label={title} hrefOf={(n) => here + queryOf(n)} {m} /><Themes groups={data.themes} {page} /><RelatedPages view={data.view} {page} />{/snippet}
		<CollectionScreen records={sets.records} small={data.small} {heading} end={others} sample={!data.release} {page} />
	{:else if content.kind === 'merchants'}
		<MerchantScreen {content} sections={data.sections} small={data.small} faces={data.faces} title={title} {heading} sample={!data.release} {here} {from} {page} />
	{:else if content.kind === 'quests' || content.kind === 'openings'}
		{#snippet none()}{/snippet}
		<ListScreen view={data.view} sections={[]} selected={null} themes={data.themes} filter={none} end={none} {title} {heading} sample={!data.release} {here} query={address.url.search} {page}>
			{#if content.texts.notShown.texts}<Aside words={m.notShown.texts} />{/if}
			{#if content.kind === 'quests'}<QuestList {content} {here} faces={data.faces} small={data.small} {page} />{:else}<OpeningsList {content} {here} {page} />{/if}
		</ListScreen>
	{:else if content.kind === 'section' || content.kind === 'errands' || content.kind === 'records' || content.kind === 'links'}
		{#snippet narrowed()}{#if filter}<ListFilter {filter} {list} {here} open={m.places.find} {page} />{/if}{/snippet}
		{#snippet pages()}{@render left()}<PageLinks paging={content.paging} label={title} hrefOf={(n) => here + queryOf(n) + (filter?.active ? '#found' : '')} {m} />{/snippet}
		<ListScreen view={data.view} sections={data.sections} selected={content.kind === 'section' ? content.section : null} themes={data.themes} filter={narrowed} end={pages} {title} {heading} sample={!data.release} {here} query={address.url.search} {page}>
			{#if content.texts.notShown.texts}<Aside words={m.notShown.texts} />{/if}
			{#if content.kind === 'section'}
				<SectionList {content} small={data.small} {page} />
			{:else if content.kind === 'links'}
				<ul class="links">
					{#each content.refs as ref (ref.id)}
						<li><TargetLink target={{ state: 'resolved', ref }} {page} /></li>
					{/each}
				</ul>
			{:else if content.kind === 'errands'}
				<Errands lists={content.lists} {page} />
			{:else}
				<!-- A list has one type of record. -->
				{#if data.view.id === 'G09'}{#each levelLists as progression (progression.id)}<GuildBeacon {progression} {page} />{/each}
				{:else if data.view.id === 'G10'}<FestivalCards progressions={levelLists} small={data.small} {page} />
				{:else if data.view.id === 'G08'}{#each levelLists as progression (progression.id)}<HouseLevels {progression} {page} />{/each}
				{:else if levelLists.length > 0}<ProgressionList progressions={levelLists} listed {page} />{/if}
				{#if recipes.length > 0}<RecipeTiles {recipes} small={data.small} {page} />{/if}
			{/if}
		</ListScreen>
	{:else if data.view.id === 'I04V'}
		{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, plus the query -->
		{#if data.figure}<p class="links"><a href="{here}?for=outfit">{m.fashion.title}: {m.fashion.enter}</a></p>{/if}
		<MoodBoard {page} />
		{#if data.figure}<OutfitView sample={!data.release} {page} />{/if}
		<RecordBackup boards {page} />
		<Themes groups={data.themes} {page} />
		<RelatedPages view={data.view} {page} />
	{:else if content.kind === 'not_connected' && data.view.id === 'A01'}
		<PhotoBoard {title} language={text.language} {page} />
	{:else if content.kind === 'not_connected'}
		<p>{m.notConnected}</p>
	{:else if content.kind === 'world'}
		<World {content} dialogues={data.dialogues} {here} title={title + part} language={text.language} {page} />
	{:else if content.kind === 'guide'}
		<Guide {content} {here} title={title + part} language={text.language} {page} />
	{:else if content.kind === 'questions'}
		<Questions {content} {here} title={title + part} language={text.language} {page} />
	{:else}
		{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
		{#if content.kind === 'entity'}<BackLink {from} view={data.view} {page} />{/if}
		{#if content.texts.notShown.texts}<p class="note">{m.notShown.texts}</p>{/if}
		{#if content.kind === 'entity' && (word?.gap || hasGaps(page, [...textsShown(content.entity, false, page), ...levelTexts(content.progressions)]))}<p class="note">{m.systems.template}</p>{/if}
		{#if content.kind === 'entity' && isGuidance(content.entity)}
			<GuidanceRecord record={content.entity} {page} />
		{:else if content.kind === 'entity' && isGoal(content.entity)}
			<GoalRecord record={content.entity} {page} />
		{:else if content.kind === 'entity'}
			{#if noted}<RecordPanel of={noted} axes={axesFor(noted.type, emote)} {page} />{/if}
			<EntityDetail entity={content.entity} dialogues={data.dialogues} given={content.given} {here} {keep} {levels} {levelLinks} {page} />
			{#if content.entity.type !== 'character'}{@render levels()}{/if}
		{/if}
	{/if}
</article>
