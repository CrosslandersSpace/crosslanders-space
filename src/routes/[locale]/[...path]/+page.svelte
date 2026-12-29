<script lang="ts">
	import { resolve } from '$app/paths';
	import { page as address } from '$app/state';
	import Aside from '../../../lib/components/Aside.svelte';
	import BackLink from '../../../lib/components/BackLink.svelte';
	import Currencies from '../../../lib/components/Currencies.svelte';
	import Errands from '../../../lib/components/Errands.svelte';
	import EntityDetail from '../../../lib/components/EntityDetail.svelte';
	import GoalRecord from '../../../lib/components/GoalRecord.svelte';
	import Guide from '../../../lib/components/Guide.svelte';
	import World from '../../../lib/components/World.svelte';
	import GuidanceRecord from '../../../lib/components/GuidanceRecord.svelte';
	import ItemScreen from '../../../lib/components/ItemScreen.svelte';
	import ListFilter from '../../../lib/components/ListFilter.svelte';
	import FashionPlace from '../../../lib/components/FashionPlace.svelte';
	import OutfitView from '../../../lib/components/OutfitView.svelte';
	import MoodBoard from '../../../lib/components/MoodBoard.svelte';
	import OpeningsList from '../../../lib/components/OpeningsList.svelte';
	import PageLinks from '../../../lib/components/PageLinks.svelte';
	import PeopleScreen from '../../../lib/components/PeopleScreen.svelte';
	import PersonScreen from '../../../lib/components/PersonScreen.svelte';
	import ProgressionList from '../../../lib/components/ProgressionList.svelte';
	import Questions from '../../../lib/components/Questions.svelte';
	import QuestList from '../../../lib/components/QuestList.svelte';
	import QuestScreen from '../../../lib/components/QuestScreen.svelte';
	import RecordBackup from '../../../lib/components/RecordBackup.svelte';
	import RecordCard from '../../../lib/components/RecordCard.svelte';
	import RecordMany from '../../../lib/components/RecordMany.svelte';
	import RecordOpen from '../../../lib/components/RecordOpen.svelte';
	import RecordOpenTemplates from '../../../lib/components/RecordOpenTemplates.svelte';
	import RecordOverview from '../../../lib/components/RecordOverview.svelte';
	import RecordPanel from '../../../lib/components/RecordPanel.svelte';
	import RecordScript from '../../../lib/components/RecordScript.svelte';
	import RelatedPages from '../../../lib/components/RelatedPages.svelte';
	import SectionList from '../../../lib/components/SectionList.svelte';
	import Sections from '../../../lib/components/Sections.svelte';
	import TargetLink from '../../../lib/components/TargetLink.svelte';
	import Themes from '../../../lib/components/Themes.svelte';
	import WordText from '../../../lib/components/WordText.svelte';
	import { joinShops } from '../../../lib/display.ts';
	import { backTo, readBack, wayBack } from '../../../lib/back.ts';
	import { axesFor, isRecordType } from '../../../lib/records/model.ts';
	import { filterQuery } from '../../../lib/filters.ts';
	import { OPENINGS, questQuery } from '../../../lib/quest-address.ts';
	import { searchQuery, SONGS } from '../../../lib/search-address.ts';
	import { TALK } from '../../../lib/waystation/talk.ts';
	import { isGuidance } from '../../../lib/contracts/guidance.ts';
	import { isGoal } from '../../../lib/contracts/listed.ts';
	import { progressionAnchor } from '../../../lib/contracts/links.ts';
	import { setPictures } from '../../../lib/pictured.ts';
	import { hasGaps, levelTexts, textsShown } from '../../../lib/gaps.ts';
	import { inLanguage } from '../../../lib/languages/mark.ts';
	import { said } from '../../../lib/languages/plaza.ts';
	import { messagesFor } from '../../../lib/messages.ts';
	import { pageContext } from '../../../lib/page-context.ts';
	import type { ListedCollection } from '../../../lib/server/read-model/read.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	setPictures(() => data.small);
	const text = $derived(messagesFor(data.locale));
	const m = $derived(text.messages);
	const content = $derived(data.content);
	/** The title is read out after every step, so it says when another page of a list has opened. */
	const number = $derived(Number(address.url.searchParams.get('page') ?? 1));
	/** The chosen currency or part of the view, which stays in the address while turning pages. */
	const list = $derived(
		content.kind === 'section'
			? content.section
			: content.kind === 'records' && content.selected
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
	const hasItems = (c: ListedCollection): boolean => (c.items ?? []).some((t) => t.state === 'resolved') || c.parts.some(hasItems);
	const marked = $derived(content.kind === 'records' && content.records.some((r) => r.type === 'collection' && hasItems(r)));
	const shops = $derived(content.kind === 'records' ? joinShops(content.records.filter((r) => r.type === 'shop')) : []);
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
	const viewTitle = $derived(content.kind === 'songs' ? m.songs.list : content.kind === 'questions' ? m.questions.title : said(data.view.title, data.locale));
	const word = $derived(content.kind === 'entity' ? page.wordOf(content.entity) : null);
	const title = $derived(word ? word.text : content.kind === 'entity' ? m.unknown : data.fashion ? m.fashion.title : viewTitle);
</script>

<!-- On the page of a person the levels stand before what other pages say. -->
{#snippet levels()}
	{#if content.kind === 'entity'}<ProgressionList progressions={content.progressions} {page} />{/if}
{/snippet}
{#if noted || data.view.id === 'I03V' || data.view.id === 'I04V' || (content.kind === 'search' && content.results.length > 0)}<RecordScript />{/if}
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
	{#if !data.fashion && !items && !data.people && !quest && !['world', 'questions', 'guide'].includes(content.kind)}{@render heading()}{/if}
	{#if data.fashion}
		<FashionPlace sample={!data.release} {page} />
	{:else if items}
		<ItemScreen
			{...items}
			listPictures={data.listPictures}
			{heading}
			picture={items.content ? (data.pictures[items.content.entity.id] ?? null) : null}
			small={data.small}
			faces={data.faces}
			model={data.model}
			hearable={data.hearable}
			allHearable={data.allHearable}
			songsSample={data.assetsSample}
			dialogues={data.dialogues}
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
	{:else if data.view.id === 'I04V'}
		{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, plus the query -->
		{#if data.figure}<p class="links"><a href="{here}?for=outfit">{m.fashion.title}: {m.fashion.enter}</a></p>{/if}
		<MoodBoard {page} />
		{#if data.figure}<OutfitView sample={!data.release} {page} />{/if}
		<RecordBackup boards {page} />
		<Themes groups={data.themes} {page} />
		<RelatedPages view={data.view} {page} />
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
		{:else if content.kind === 'quests'}
			<QuestList {content} {here} {page} />
			<RelatedPages view={data.view} {page} />
		{:else if content.kind === 'openings'}
			<OpeningsList {content} {here} {page} />
		{:else}
			{#if data.view.id === 'I03V'}
				<RecordOverview {page} />
				<RecordOpen {page} />
				<RecordBackup {page} />
				<h2>{m.collections}</h2>
				{#if marked}<RecordMany below {page} /><RecordOpenTemplates {page} />{/if}
			{/if}
			{#if data.sections.length > 1}
				<Sections
					sections={data.sections}
					selected={content.kind === 'section' ? content.section : null}
					view={data.view.id}
					{here}
					{page}
				/>
			{/if}
			<Themes groups={data.themes} {page} />
			{#if filter}<ListFilter {filter} {list} {here} {page} />{/if}
			{#if content.kind === 'section'}
				<SectionList {content} {page} />
			{:else if content.kind === 'links'}
				{#if content.refs.length > 0}
					<ul class="links">
						{#each content.refs as ref (ref.id)}
							<li><TargetLink target={{ state: 'resolved', ref }} {page} /></li>
						{/each}
					</ul>
				{/if}
				{@render left()}
			{:else if content.kind === 'errands'}
				<Errands lists={content.lists} {page} />
			{:else if content.kind !== 'search' && content.kind !== 'songs'}
				{#if content.currencies.length > 0}
					<Currencies lists={content.currencies} selected={content.selected} {here} keep={filter ? filterQuery(null, { text: filter.text, way: filter.way, marks: [] }).replace('?', '&') : ''} {page} />
				{/if}
				<!-- A list has one type of record. -->
				<ProgressionList progressions={content.records.filter((r) => r.type === 'progression')} listed {page} />
				{#if shops.length > 1}<p class="note">{m.stockNote}</p>{/if}
				{#each shops as { shop, places } (shop.position)}<RecordCard record={shop} {places} noted={shops.length > 1} {page} />{/each}
				{#each content.records.filter((r) => r.type !== 'progression' && r.type !== 'shop') as record, i (`${content.paging.page}/${i}`)}
					<RecordCard {record} own={data.view.id === 'I03V'} {page} />
				{/each}
			{/if}
			{#if content.kind !== 'songs'}<PageLinks paging={content.paging} label={title} hrefOf={(n) => here + queryOf(n) + (filter?.active ? '#found' : '')} {m} />{/if}
			<RelatedPages view={data.view} {page} />
		{/if}
	{/if}
</article>
