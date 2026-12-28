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
	const isSame = (a: Target, b: Target) => JSON.stringify(a) === JSON.stringify(b);

	/** What a mount or an emote says about how to get it. */
	const gained = $derived(
		entity.type === 'item'
			? [...(entity.systems?.mount ?? []), ...(entity.systems?.emote ?? [])].flatMap((g) => g.acquisition ?? [])
			: []
	);
	/** The ways are all in the list of ways too: then only how sure they are is left to say, and it is said there. */
	const waysListed = $derived(
		entity.type === 'item' &&
			gained.every(({ value }) =>
				value
					? value.every((w) =>
							entity.acquisition.some(
								(g) => g.kind === w.method && g.rows.some((a) => isSame(a.via, w.via) && a.level === w.level)
							)
						)
					: entity.acquisition.length === 0
			)
	);
	const waysClaims = $derived(
		waysListed
			? gained.filter((g, i) => (g.state !== 'confirmed_source' || g.reasons.length > 0) && gained.findIndex((o) => sameSureness(o, g)) === i)
			: []
	);
	/** What more there is, and why there is nothing if the page has nothing else to say that with. */
	const linksOf = (claims: ItemLinks['moreUses'], shown: boolean) => ({
		some: (claims ?? []).filter((c) => c.value),
		none: shown || (claims ?? []).some((c) => c.value) ? [] : (claims ?? []).filter((c) => c.reasons.length > 0)
	});
	const moreSources = $derived(linksOf(entity.type === 'item' ? entity.moreSources : null, entity.type === 'item' && (entity.acquisition.length > 0 || waysClaims.length > 0)));
	const moreUses = $derived(linksOf(entity.type === 'item' ? entity.moreUses : null, entity.type === 'item' && entity.uses.length > 0));
	const hasWays = $derived(entity.type === 'item' && (entity.acquisition.length > 0 || waysClaims.length + moreSources.some.length + moreSources.none.length > 0));
	const hasUses = $derived(entity.type === 'item' && (entity.uses.length > 0 || moreUses.some.length + moreUses.none.length > 0));
	/** The ways as they are shown. What many of them cost can be the same long list of things. */
	const ways = $derived.by(() => {
		if (entity.type !== 'item') return [];
		const groups = entity.acquisition.map((group) => ({ group, rows: joinRows(group.rows, 'via', nameOf).sort((a, b) => Number(!!a.row.gives) - Number(!!b.row.gives)) }));
		const marks = listMarks(groups.flatMap((g) => g.rows.map(({ row }) => row.costs ?? [])));
		return groups.map(({ group, rows }) => ({ group, rows: rows.map((r) => ({ ...r, marks: marks.shift() })) }));
	});
	/** An offering has the preferences that the list of gifts has: they are said once, there. */
	const giftsBelow = $derived.by(() => {
		if (entity.type !== 'item' || entity.systems?.offering?.length !== 1) return null;
		const { suitability } = entity.systems.offering[0]!;
		const gifts = entity.uses.find((g) => g.kind === 'gift');
		if (suitability?.state !== 'confirmed_source' || suitability.reasons.length > 0 || !gifts || gifts.total > gifts.rows.length) return null;
		if (gifts.rows.some((u) => u.match === 'tags')) return null;
		const keysOf = (rows: { of: Target; preference: string }[]) =>
			[...new Set(rows.map((r) => JSON.stringify([r.of, r.preference])))].sort().join();
		const offered = suitability.value.preferences.flatMap((p) => p.preferences.map((preference) => ({ of: p.recipient, preference })));
		return keysOf(offered) === keysOf(gifts.rows.map((u) => ({ of: u.target, preference: u.preference }))) ? `#${gifts.key}` : null;
	});
	/** In one sentence at the end, instead of a heading for each with the same words below it. */
	const silent = $derived.by(() => {
		const parts: [string, boolean][] = [[m.description, entity.type !== 'recipe' && !about && !withheld]];
		if (entity.type === 'item')
			parts.push(
				[m.acquisition, !hasWays],
				[m.uses, !hasUses && !entity.howToUse?.some((c) => c.value)],
				[m.sell, entity.sell.length === 0],
				[m.recorded.trade, entity.tradeMarks === null && seenOf(entity, ['can_be_gifted', 'can_be_sold']).length === 0]
			);
		else if (entity.type === 'recipe') parts.push([m.station, entity.options.every((o) => o.station.state === 'not_given') && !entity.stations?.some((c) => c.value) && seenOf(entity, ['shown_at_station']).length === 0]);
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
			: entity.type === 'item'
				? titlesOf([
						[m.recorded.howToUse, entity.howToUse === undefined],
						[m.recorded.inspect, entity.inspectTexts === undefined],
						[m.recorded.trade, entity.tradeMarks === undefined],
						[m.recorded.cooperation, entity.cooperation === undefined],
						[m.recorded.purchase, entity.purchaseCondition === undefined && entity.acquisition.some((g) => g.kind === 'buy')],
						[m.itemLinks.field, entity.moreSources === undefined || entity.moreUses === undefined],
						[m.recorded.respawn, entity.respawn === undefined && !!entity.systems?.resource]
					])
				: entity.type === 'character'
					? titlesOf([
							[m.people.speaksIn, !entity.speakersRead],
							[m.lore.nature, entity.nature === undefined],
							[m.lore.relations, entity.relations === undefined]
						])
					: ''
	);
	/** About a part that the game files say nothing of, so that the page does not have it. */
	const seenElsewhere = $derived(entity.type === 'item' ? (entity.seenInGame ?? []).filter((f) => isOfSystem(f.what) && !seenAt(f.what, entity.systems)) : []);
	const classes = $derived(
		entity.type === 'item'
			? // The season stands with the resource, with what it does not mean.
				[...Map.groupBy(entity.classification.filter((c) => c.kind !== 'season' || !entity.systems?.resource?.length), (c) => c.kind)].map(([kind, all]) => ({ kind, labels: all.map((c) => c.label) }))
			: []
	);
	const nameOf = (target: Target) => (target.state === 'resolved' ? (page.wordOf(target.ref)?.text ?? null) : null);
	const makes = $derived(entity.type === 'item' ? (entity.makes?.rows ?? []) : []);
	/** Why there is none is not said, so it does not tell two lines apart. */
	const shownMerchant = ({ merchant }: { merchant: Target }): Target => (merchant.state === 'resolved' ? merchant : { state: 'not_given' });
	const recipesOf = (product: string) => makes.filter((r) => r.kind === 'recipe' && r.product === product);
	/** What its recipe or its building says of the material, without which one it is: so that equal lines stay equal. */
	const madeWith = (target: Target) =>
		target.state !== 'resolved' ? [] : makes.filter((r) => r.product === target.ref.id).map(({ kind, state, condition }) => ({ kind, state, condition }));
	/** The condition of all of them that have one, which is then said once. */
	const sharedTags = $derived.by(() => {
		const all = makes.flatMap((r) => (r.condition?.kind === 'condition' && r.condition.tags?.length ? [r.condition.tags] : []));
		return all.length > 1 && all.every((tags) => JSON.stringify(tags) === JSON.stringify(all[0])) ? all[0]! : null;
	});
	/** Then it is said once above the entries. */
	const byCondition = ({ rows }: { rows: { match: string }[] }) => rows.length > 1 && rows.every((r) => r.match === 'tags');
	/** What a number counts stands beside it; a missing one is only that. */
	const amount = (quantity: Quantity, words: (amount: string) => string) =>
		quantity.state === 'given' ? words(quantityText(quantity, m)) : m.quantityUnknown;
	/** How the list of the group can be asked for this item: as something named, or as what meets a condition. */
	const listWith = ({ kind, rows }: ItemPage['uses'][number]): keyof typeof m.item.find | null => {
		const only = rows.every((u) => u.match === 'tags');
		if (kind === 'craft') return only ? 'material_condition' : 'material';
		if (kind === 'gift') {
			const not = rows.every((u) => u.preference === 'dislike');
			return only ? (not ? 'disliked_condition' : 'liked_condition') : not ? 'disliked' : 'liked';
		}
		if (kind === 'buy' && rows.some((u) => u.merchant.state !== 'not_given')) return only ? 'cost_condition' : 'cost';
		return null;
	};
	/** A later page of a list was asked for: then its part is open, also where a browser does not do that. */
	const isOpen = (groups: RelationGroup<string, unknown>[]) => groups.some((g) => g.paging.page > 1);
	const refOf = ({ type, id }: PageEntity): EntityRef => ({ type, id });
	/** Said so, or the space before it would go. */
	const DOT = ' · ';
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

<!-- Different things with one name. Each stays within reach by its number. -->
<!-- `word`: of what is made, for those who hear the links alone. -->
{#snippet recipeLinks(id: string, word: Word)}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
	{#each recipesOf(id) as { ref } (ref.id)}{DOT}<a href={page.pathOf(ref)}>{m.item.recipe}<span class="raw">: <span lang={languageOf(word, page.locale)}>{word.text}</span></span></a>{/each}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/snippet}
{#snippet sameNamed(twins: JoinedRow<unknown>['twins'], recipes = false)}
	{#if twins.length > 0}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
		<p class="note">
			{m.item.sameNamed(twins.length)}:
			{#each twins as { target, count }, i (target.ref.id)}{i > 0 ? m.search.between : ''}<a href={page.pathOf(target.ref)}>{target.ref.id}</a>{#if count > 1}{` ${m.sameEntries(count)}`}{/if}{#if recipes}{@render recipeLinks(target.ref.id, { text: target.ref.id, fallback: null, ours: true })}{/if}{/each}
		</p>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
{/snippet}

{#if entity.type === 'recipe'}
	<RecipeOptions recipe={entity} level={2} {page} />
{:else if entity.type === 'item'}
	<!-- Its description is below, behind its title. -->
{:else if about}
	<h2>{m.description}</h2>
	<RecordText of={entity} field={about} {page} />
{:else if withheld}
	<h2>{m.description}</h2>
	<p class="unknown">{m.unknown}</p>
{/if}

{#if entity.type === 'item'}
	<!-- It holds for all that follows, so it stands above it. -->
	{#if systemParts(entity.systems ?? {}).length > 0}<p class="note">{m.systems.basis}</p>{/if}
	{#if hasWays}
		<Fold id="part-ways" title={m.acquisition} open={isOpen(entity.acquisition)}>
			{#each waysClaims as claim, i (i)}<ClaimState block {claim} {page} />{/each}
			{#each ways as { group, rows } (group.key)}
				{@render heading(group, m.method[group.kind])}
				{#each group.kind === 'buy' ? (entity.purchaseCondition ?? []) : [] as claim, i (i)}
					<p>{m.recorded.purchase}: <ClaimState {claim} {page} /></p>
				{/each}
				{#if byCondition(group)}<p class="note">{m.item.allByCondition}</p>{/if}
				{#each openOf(group.rows, m) as words (words)}<p class="note">{words}</p>{/each}
				<ul>
					{#each rows as { row: a, count, twins, marks }, i (i)}
						<li>
							{#if a.gives}{m.item.forRecipe}:{/if}
							{#each holdersOf(a) as { kind, target }, h (h)}{h > 0 ? m.search.between : ''}{m.item.holder[kind]}: <TargetLink {target} {page} />{:else}<TargetLink target={a.via} {page} />{/each}
							{#if a.level !== null}({m.level} {a.level}){/if}
							– <Digits text={amount(a.quantity, m.item.gets)} {page} />
							{#if a.match === 'tags' && !byCondition(group)}({m.meetsCondition}){/if}
							{#if count > 1}{m.sameEntries(count)}{/if}
							{@render sameNamed(twins)}
							{#if a.costs}
								<p class="part">{m.costs}</p>
								<Slots slots={a.costs} {marks} {page} />
							{/if}
						</li>
					{/each}
				</ul>
				<ListsWith {entity} way={group.kind === 'buy' ? 'offer' : null} {page} />
				{@render pages(group, m.method[group.kind])}
			{/each}
			<ItemLinkList claims={moreSources.some} {page} />
			{#each moreSources.none as claim, i (i)}<ClaimState block {claim} {page} />{/each}
		</Fold>
	{/if}
	{#if entity.openedBy?.length}<OpenedBy fold claims={entity.openedBy} {page} />{/if}
	{#if hasUses}
		<Fold id="part-uses" title={m.uses} open={isOpen(entity.uses)}>
			{#each entity.uses as group (group.key)}
				{@render heading(group, m.use[group.kind])}
				{#if byCondition(group)}<p class="note">{m.item.allByCondition}</p>{/if}
				{#if group.kind === 'craft' && entity.makes}
					<p class="note"><Digits text={m.item.makes(entity.makes.recipes, entity.makes.buildings)} {page} /></p>
					{#if sharedTags}
						<div class="note line">{m.item.sharedCondition}<Tags tags={sharedTags} inline {page} /></div>
					{:else if entity.makes.rows.some((r) => r.condition?.kind === 'condition')}<p class="note">{m.item.ownCondition}</p>{/if}
				{/if}
				<ul>
					{#each joinRows(group.rows.map((u) => ({ ...u, merchant: shownMerchant(u), made: group.kind === 'craft' ? madeWith(u.target) : [] })), 'target', nameOf) as { row: u, count, twins }, i (i)}
						<li>
							{#if u.preference !== 'not_given'}{m.preference[u.preference]}:{/if}
							<TargetLink target={u.target} {page} />
							{#if u.use !== 'gift'}– <Digits text={amount(u.quantity, m.item.needs[u.use])} {page} />{/if}
							{#if u.purchaseQuantity.state === 'given'}· <Digits text={amount(u.purchaseQuantity, m.item.forPieces)} {page} />{/if}
							{#if u.merchant.state === 'resolved'}· {m.item.merchant}: <TargetLink target={u.merchant} {page} />{/if}
							{#if u.match === 'tags' && !byCondition(group)}({m.meetsCondition}){/if}
							{#if count > 1}{m.sameEntries(count)}{/if}
							{#each u.made as { kind, state, condition }, j (j)}
								{#if kind === 'building'}· {m.item.building}{/if}
								{#if condition?.kind === 'choice'}
									· {m.amongOptions(condition.options)}
								{:else if condition && 'tags' in condition && !(sharedTags && condition.kind === 'condition' && condition.tags?.length)}
									{#if condition.kind === 'target'}({m.conditional}){:else if !condition.tags?.length}· {m.condition}{/if}
									<Tags tags={condition.tags} inline {page} />
								{/if}
								{#if state && state !== 'confirmed_source'}<ClaimState claim={{ state, reasons: [] }} {page} />{/if}
							{/each}
							{#if group.kind === 'craft' && u.target.state === 'resolved' && twins.length === 0}{@render recipeLinks(u.target.ref.id, page.wordOf(u.target.ref) ?? { text: u.target.ref.id, fallback: null, ours: true })}{/if}
							{@render sameNamed(twins, group.kind === 'craft')}
						</li>
					{/each}
				</ul>
				<ListsWith {entity} way={listWith(group)} {page} />
				{@render pages(group, m.use[group.kind])}
			{/each}
			<ItemLinkList claims={moreUses.some} {page} />
			{#each moreUses.none as claim, i (i)}<ClaimState block {claim} {page} />{/each}
		</Fold>
	{/if}
	{#if entity.sell.length > 0 || entity.sellMenu}
		<Fold id="part-sell" title={m.sell}>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
			{#if entity.sell.length > 0}<p class="links"><a href="/{page.locale}/{viewById('G06').path}?list=sales">{m.filter.toList(m.systems.sections.sales)}</a></p>{/if}
			{#each countSame(entity.sell) as { one, count }, i (i)}
				<Slots slots={one} {page} />
				{#if count > 1}<p class="note">{m.sameEntries(count)}</p>{/if}
			{/each}
			{#if entity.sellMenu}<SellMenu menu={entity.sellMenu} {page} />{/if}
		</Fold>
	{/if}
	{#if entity.instrument?.value}
		<Fold id="part-prefers" title={m.songs.prefers}>
			<ol>{#each entity.instrument.value.parts as part, i (i)}<li>{m.songs.part[part]}</li>{/each}</ol>
			<p class="note">{m.songs.prefersNote}</p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
			<p class="links"><a href="/{page.locale}/{viewById('I01V').path}{SONGS}">{m.songs.list}</a></p>
		</Fold>
	{/if}
	<!-- What it is in the systems of the game comes after what it is for: these parts are long, and mostly about what is open. -->
	{#if entity.systems}<ItemSystems systems={entity.systems} seen={entity} respawn={entity.respawn ?? []} {waysListed} {giftsBelow} {page} />{/if}
	<ItemMarks item={entity} {page} />
	{#if seenElsewhere.length > 0}
		<Fold title={m.seen.title}><SeenAnswers facts={seenElsewhere} {page} /></Fold>
	{/if}
	{#if about || withheld}
		<Fold title={m.description}>
			{#if about}<RecordText of={entity} field={about} {page} />{:else}<p class="unknown">{m.unknown}</p>{/if}
		</Fold>
	{/if}
	<ItemTexts item={entity} description={about ? (page.textOf(entity, about)?.text ?? null) : null} {page} />
	<Fold id="part-limit" title={[...(classes.length > 0 ? [m.search.categories] : []), m.item.limitTitle].join(m.search.between)}>
		{#if classes.length > 0}
			<div class="line">
				{#each classes as { kind, labels }, i (kind)}{i > 0 ? ' · ' : ''}{m.search.kinds[kind]}: <Labels {labels} {page} />{/each}
			</div>
		{/if}
		<ItemLimit item={entity} {page} />
		<InferredAnswers facts={entity.inferredFromGame} {page} />
	</Fold>
{:else if entity.type === 'quest'}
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
	{#if entity.type === 'item' && entity.testWays}<p>{m.item.testWays(entity.testWays)}</p>{/if}
	{#if silent.length > 0}<p class="unknown">{m.nothingAbout(silent.join(m.search.between))}</p>{/if}
{/snippet}
{#if entity.type === 'quest' || entity.type === 'recipe'}<InferredAnswers facts={entity.inferredFromGame} {page} />{/if}
<!-- Quests that name this one stand among its connections. -->
{#if 'backlinks' in entity}
	<Backlinks fold={entity.type === 'item'} entity={{ shops: entity.shops, backlinks: entity.backlinks.filter((b) => !isQuestLink(b.kind)) }} {pages} {heading} {dialogues} {page} />
{/if}
{#if entity.type !== 'item'}{@render missing()}{:else if noField || silent.length > 0 || entity.testWays}<Fold id="part-missing" title={m.item.missing}>{@render missing()}</Fold>{/if}
