<script lang="ts">
	import type { Snippet } from 'svelte';
	import { isQuestLink } from '../contracts/quest-relations.ts';
	import { aboutField } from '../gaps.ts';
	import type { PageContext } from '../page-context.ts';
	import { seenOf } from '../seen.ts';
	import type { GivenQuests, PageEntity, RelationGroup } from '../server/read-model/read.ts';
	import Backlinks from './Backlinks.svelte';
	import CharacterRelations from './CharacterRelations.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GiftReactions from './GiftReactions.svelte';
	import GiftXp from './GiftXp.svelte';
	import InferredAnswers from './InferredAnswers.svelte';
	import NamingRows from './NamingRows.svelte';
	import OpenedBy from './OpenedBy.svelte';
	import PageLinks from './PageLinks.svelte';
	import PageParts from './PageParts.svelte';
	import RecordText from './RecordText.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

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
	const noField = $derived(
		entity.type === 'character'
			? titlesOf([
					[m.people.speaksIn, !entity.speakersRead],
					[m.lore.nature, entity.nature === undefined],
					[m.lore.relations, entity.relations === undefined]
				])
			: ''
	);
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

{#if entity.type === 'character'}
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
	{#if noField}<p class="unknown">{m.questMap.notInRelease(noField)}</p>{/if}
	{#if silent.length > 0}<p class="unknown">{m.nothingAbout(silent.join(m.search.between))}</p>{/if}
{/snippet}
{#if entity.type === 'recipe'}<InferredAnswers facts={entity.inferredFromGame} {page} />{/if}
{#if 'backlinks' in entity}
	<Backlinks entity={{ shops: entity.shops, backlinks: entity.backlinks.filter((b) => !isQuestLink(b.kind)) }} {pages} {heading} {dialogues} {page} />
{/if}
{@render missing()}
