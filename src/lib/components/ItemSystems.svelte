<script lang="ts">
	import { claimWords, reasonWords, mergeRarities, sameSureness, saysNoWay, systemParts, type Sureness } from '../claims.ts';
	import { viewById, type ViewId } from '../contracts/views.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import { ITEM_SYSTEMS, type ClaimState as State, type Emote, type Gained, type ItemSystems, type Resource } from '../contracts/systems.ts';
	import type { LabelRef } from '../contracts/web.ts';
	import type { SeenInGame } from '../contracts/seen.ts';
	import { aside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import { hasChecked, seenAt } from '../seen.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import CostOptions from './CostOptions.svelte';
	import Digits from './Digits.svelte';
	import DyeFacts from './DyeFacts.svelte';
	import FactRow from './FactRow.svelte';
	import Fold from './Fold.svelte';
	import Labels from './Labels.svelte';
	import OfferingFacts from './OfferingFacts.svelte';
	import PlacementFacts from './PlacementFacts.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import SeenInSets from './SeenInSets.svelte';
	import TargetLink from './TargetLink.svelte';
	import ToolSteps from './ToolSteps.svelte';

	/**
	 * The page says above it that all of this was read from the game files.
	 * `listed`: one of many on a page that has the title, the note and `said` for all of them.
	 * `waysListed`: how to get a mount or an emote stands in a list of its own on this page.
	 * `just`: the parts that are wanted here.
	 * `respawn`: when a resource is there again. `seen`: the item with what somebody saw of it in the game.
	 * `giftsBelow`: the address of the gifts on this page, if an offering has the same preferences.
	 */
	let {
		systems,
		listed = false,
		said = [],
		waysListed = false,
		giftsBelow = null,
		respawn = [],
		seen = {},
		just,
		page
	}: { systems: ItemSystems; just?: readonly (typeof ITEM_SYSTEMS)[number][]; seen?: SeenInGame; respawn?: NonNullable<ItemFacts['respawn']>; listed?: boolean; said?: Sureness[]; waysListed?: boolean; giftsBelow?: string | null; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const isAside = aside() !== null;
	const isNameless = (l: LabelRef) => 'label' in l && l.state === 'no_text';
	/** The list in which the item stands because of this. */
	const LISTS: Partial<Record<(typeof ITEM_SYSTEMS)[number], [ViewId, keyof typeof m.sections]>> = {
		building: ['G08', 'buildings'],
		house: ['G08', 'houses'],
		mount: ['G11', 'mounts'],
		emote: ['G12', 'emotes'],
		resource: ['G07', 'resources'],
		harvestSource: ['G07', 'harvest'],
		offering: ['G09', 'offerings']
	};
	const footprint = $derived(systems.footprint);
	const seenOfSystem = (system: (typeof ITEM_SYSTEMS)[number]) => (seen.seenInGame ?? []).filter((f) => seenAt(f.what, systems) === system);
	/** What no single entry of a part has a place for. */
	const seenIn = (system: (typeof ITEM_SYSTEMS)[number]) => seenOfSystem(system).filter((f) => !f.place);
	const seenSize = (i: number) => (seen.seenInGame ?? []).filter((f) => seenAt(f.what, systems) === 'footprint' && f.place?.[0] === i);
	const resource = $derived(mergeRarities(systems.resource ?? []));
	const parts = $derived(systemParts(systems).filter((p) => !just || just.includes(p.system)));
	/** Without the reason that the placement right above gives already. */
	const footprintClaim = $derived(
		footprint && {
			state: footprint.state,
			reasons: footprint.reasons.filter(
				(r) => r !== 'only_on_item_without_placeable_tag' || !systems.placement?.reasons.includes('no_placeable_tag')
			)
		}
	);
	/** That it is in a list of rewards is the reason of the claim, and that list has no name to show. */
	const waysOf = ({ acquisition }: Gained) =>
		(acquisition?.value ?? []).filter((w) => w.via.state === 'resolved' || acquisition!.reasons.length === 0);
	/** Said once for all settings of the mount: none of them has a value. */
	const movements = $derived(
		(systems.mount ?? [])
			.flatMap((g) => g.movement ?? [])
			.filter((c, i, all) => c.state !== 'not_applicable' && all.findIndex((o) => sameSureness(o, c)) === i)
	);
	/** Two that are open for the same reason have one line. */
	const seasonAndRarity = ({ season, rarity }: Resource[number]) =>
		season && rarity && !season.value && !rarity.value && sameSureness(season, rarity)
			? [{ title: [m.season, m.rarity].join(page.m.search.between), claim: season }]
			: [{ title: m.season, claim: season }, { title: m.rarity, claim: rarity }];
	/** A general note is for something that is there. */
	const noteOf = (system: (typeof ITEM_SYSTEMS)[number]) => {
		if ((system === 'placement' || system === 'footprint') && !systems[system]?.value) return null;
		if (system === 'dye') return systems.dye!.some((d) => d.dyeing.value) ? m.notes.dye : null;
		// Its own facts say all that is open then.
		if (system === 'placement' && systems.placement?.value?.some((p) => p.surfaceState === 'read_in_client')) return '';
		if (system === 'footprint') return [m.notes.footprint, footprint?.value?.shape ? m.footprintRead : m.footprintOpen].join(m.space);
		if (system !== 'offering') return m.notes[system];
		return systems.offering!.some(
			(o) => o.recipients.value?.kinds.includes('beacon') || o.cost?.value || o.contribution?.value?.rewards
		)
			? m.notes.offering
			: null;
	};
</script>

<!-- In a list the same words would be a heading for every entry. -->
{#snippet part(title: string)}
	{#if listed}<p class="part">{title}</p>{:else}<h3>{title}</h3>{/if}
{/snippet}
<!-- Several settings of the game files can be the same item. None of them is the main one. -->
{#snippet which(all: unknown[], i: number)}
	{#if all.length > 1}{@render part(m.variant(i + 1))}{/if}
{/snippet}
{#snippet name(state: State)}
	{#if state !== 'confirmed_source'}<FactRow title={m.name} claim={{ state, reasons: [] }} has={false} {page} />{/if}
{/snippet}

{#snippet animation({ play, parts, music }: NonNullable<Emote['motion']>)}
	<p>
		{m.motion}: {m.play[play]}{#each parts as { phase, seconds }, i (i)}{i > 0 ? ' / ' : ' – '}{m.phase[phase]}
			{m.seconds(Math.round(seconds * 100) / 100)}{/each}
	</p>
	<Aside words={m.motionBasis} />
	{#if music}<p>{m.motionMusic}</p>{/if}
{/snippet}

{#snippet facts(system: (typeof ITEM_SYSTEMS)[number])}
	{#if system === 'building'}
		{#each systems.building! as b, i (i)}
			{@render which(systems.building!, i)}
			{@render name(b.nameState)}
			{#if b.materials}
				{@render part(m.materials)}
				{#if b.materials.value}<CostOptions options={b.materials.value} pictured {page} />{/if}
				<ClaimState block claim={b.materials} {said} {page} />
			{/if}
			{#if b.placement}
				{#if !listed}<h3>{m.titles.placement}</h3>{/if}
				<PlacementFacts placement={b.placement} {listed} {said} {page} />
			{/if}
		{/each}
	{:else if system === 'placement'}
		<PlacementFacts placement={systems.placement!} {page} />
		{#if systems.seenOn}<SeenInSets title={m.seenOnTitle} seen={systems.seenOn} words={m.seenOn} {page} />{/if}
	{:else if system === 'footprint'}
		{#if footprint?.value}
			{#each footprint.value.sizes as s, i (i)}<p>{[m.cells(s.depth, s.width, s.height), ...(s.turns ?? []).map((t) => m.turns[t])].join(' – ')}</p><SeenAnswers facts={seenSize(i)} {page} />{/each}
			{#if footprint.value.sizes.length > 1}<Aside words={m.severalValues} />{/if}
		{/if}
		<p>
			<ClaimState claim={footprintClaim!} {page} />{#if footprint?.value && footprint.value.axisBasis !== 'checked_in_game'}{m.space}{footprint.value.axisBasis === 'read_in_client' ? m.axesRead : m.axesInferred}{/if}
		</p>
		{#if systems.seenAs}<SeenInSets title={m.seenAsTitle} seen={systems.seenAs} words={m.seenAs} said={systems.seenOn ? [systems.seenOn] : []} {page} />{/if}
	{:else if system === 'mount' || system === 'emote'}
		{#each systems[system]! as g, i (i)}
			{@render which(systems[system]!, i)}
			{@render name(g.nameState)}
			{#if g.acquisition && !g.acquisition.value && !listed && isAside}<Aside about={m.acquisition} words={claimWords(g.acquisition, page.m)} />
			{:else if g.acquisition && !waysListed && !(listed && system === 'emote' && saysNoWay(g, said))}
				<p>
					{#if listed || waysOf(g).length > 0}{m.acquisition}:{/if}
					{#each waysOf(g) as way, j (j)}
						{j > 0 ? ' / ' : ''}{page.m.method[way.method]}{#if way.method !== 'available_from_the_start'}: <TargetLink target={way.via} {page} />{/if}
						{#if way.level !== null}({page.m.level} {way.level}){/if}
						{#if way.quantity.state === 'given'}<Digits text={m.raw(way.quantity.value)} {page} />{/if}
					{:else}{#if listed && g.acquisition.reasons.some((r) => r === 'reward_table_grantor_not_found' || r === 'no_level_states_the_reward_of_the_table')}{m.inRewardList}{/if}{/each}
					<ClaimState claim={g.acquisition} {said} {page} />
				</p>
			{/if}
			{#if 'motion' in g && g.motion?.persons}<p>{m.motionPersons(g.motion.persons)}</p>{/if}
			{#if !listed && 'motion' in g && g.motion}{@render animation(g.motion)}{/if}
		{/each}
		{#each system === 'mount' ? movements : [] as { state, reasons }, i (i)}
			<!-- Without "this does not mean there is none": what the gap leaves open is said more exactly here. -->
			<Aside about={m.movement} state={state} words={[...(reasons.length > 0 ? reasonWords({ reasons }, m) : [state === 'not_observed' ? m.notStated : m.state[state]]), m.movementOpen].join(m.space)} />
		{/each}
	{:else if system === 'house'}
		{#each systems.house! as h, i (i)}
			{@render which(systems.house!, i)}
			{#if h.value}
				{@render part(m.purchase)}
				<CostOptions options={h.value.purchase} pictured {page} />
				{#if h.value.number.state === 'given'}<p>{m.houseNumber}: {h.value.number.value}</p>{/if}
			{/if}
			<ClaimState block claim={h} {said} {page} />
		{/each}
	{:else if system === 'resource'}
		{#each resource.resource as r, i (i)}
			{@render which(resource.resource, i)}
			<ul>
				{#each Map.groupBy(r.classes.value ?? [], (c) => c.group) as [group, labels] (group)}{#if isAside && labels.every(isNameless)}<Aside about={m.groups[group]} words={(labels.length > 1 ? page.m.namelessLabels(labels.length, false) : page.m.namelessLabel)} />{:else}<li>{m.groups[group]}: <Labels {labels} {page} /></li>{/if}{/each}
				{#if r.classes.state !== 'confirmed_source'}<FactRow as="li" title={m.groups.unknown} claim={r.classes} has={false} {page} />{/if}
				{#each seasonAndRarity(r) as { title, claim } (title)}
					{#if claim}
						<FactRow as="li" {title} {claim} has={!!claim.value} {page}>{#if claim.value}<Labels labels={claim.value} {page} />{/if}</FactRow>
					{/if}
				{/each}
			</ul>
			{#if resource.merged}<Aside words={m.eachRarity} />{/if}
		{/each}
		{#each respawn as claim, i (i)}<FactRow title={page.m.recorded.respawn} {claim} has={false} {page} />{/each}
	{:else if system === 'harvestSource'}
		{#each systems.harvestSource! as h, i (i)}
			{@render which(systems.harvestSource!, i)}
			<FactRow title={m.tool} claim={h.tool} has={!!h.tool.value} {page}>{#if h.tool.value}<TargetLink target={h.tool.value} {page} />{/if}</FactRow>
			<ToolSteps steps={h.steps ?? []} {page} />
		{/each}
	{:else if system === 'offering'}
		{#each systems.offering! as o, i (i)}
			{@render which(systems.offering!, i)}
			<OfferingFacts offering={o} {giftsBelow} {page} />
		{/each}
	{:else if system === 'dye'}
		{#each systems.dye! as d, i (i)}
			{@render which(systems.dye!, i)}
			<DyeFacts dye={d} {page} />
		{/each}
	{/if}
	<SeenAnswers facts={seenIn(system)} {page} />
	{#if !listed && noteOf(system)}<Aside words={noteOf(system)!} />{/if}
	{#if hasChecked(seenOfSystem(system))}<Aside words={page.m.seen.exception} />{/if}
{/snippet}

{#each parts as { system, titles } (system)}
	{#if listed}{@render facts(system)}{:else}
		<Fold id="part-{system}" title={titles.map((t) => m.titles[t]).join(page.m.search.between)}>
			{#if LISTS[system]}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
				<p class="links"><a href="/{page.locale}/{viewById(LISTS[system][0]).path}?list={LISTS[system][1]}">{page.m.filter.toList(m.sections[LISTS[system][1]])}</a></p>
			{/if}
			{@render facts(system)}
		</Fold>
	{/if}
{/each}
