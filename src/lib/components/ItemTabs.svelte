<script lang="ts">
	import type { ItemLinks } from '../contracts/item-links.ts';
	import { viewById } from '../contracts/views.ts';
	import type { EntityRef, Quantity, Target, WithheldTexts } from '../contracts/web.ts';
	import { joinRows, listMarks, quantityText, countSame, type JoinedRow } from '../display.ts';
	import { aside, flatten } from '../doubts.ts';
	import { aboutField } from '../gaps.ts';
	import { languageOf, type Word } from '../hints.ts';
	import { firstFacts, isKnown, isMadeOnly, saidFirst } from '../item-brief.ts';
	import { factTitle, holdersOf, openOf, type FactKey, type ItemFactsPage, type System } from '../item-facts.ts';
	import { PLACED, WORN } from '../messages-screen.ts';
	import { pageContext, type PageContext } from '../page-context.ts';
	import { SONGS } from '../search-address.ts';
	import { isOfSystem, seenAt, seenOf } from '../seen.ts';
	import type { Goes as GoesOn } from '../server/read-model/goes.ts';
	import type { ItemPage, RelationGroup } from '../server/read-model/read.ts';
	import type { Snippet } from 'svelte';
	import AboutPage from './AboutPage.svelte';
	import Aside from './Aside.svelte';
	import Backlinks from './Backlinks.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import Fold from './Fold.svelte';
	import GameTabs from './GameTabs.svelte';
	import Goes from './Goes.svelte';
	import GivenWays from './GivenWays.svelte';
	import InferredAnswers from './InferredAnswers.svelte';
	import ItemLimit from './ItemLimit.svelte';
	import ItemLinkList from './ItemLinkList.svelte';
	import ItemMarks from './ItemMarks.svelte';
	import ItemSystems from './ItemSystems.svelte';
	import ItemTexts from './ItemTexts.svelte';
	import Labels from './Labels.svelte';
	import ListsWith from './ListsWith.svelte';
	import OpenedBy from './OpenedBy.svelte';
	import PageLinks from './PageLinks.svelte';
	import Pieces from './Pieces.svelte';
	import RecordText from './RecordText.svelte';
	import SayAll from './SayAll.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import SellMenu from './SellMenu.svelte';
	import Slots from './Slots.svelte';
	import SongFine from './SongFine.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';
	import ViaLink from './ViaLink.svelte';

	/**
	 * All that the site has about an item, in four tabs: how to get it, what it is for, how to place or wear it, and the details.
	 * What is open or unsure stands in the last one, with the title of what it is about. `boards`: what the reader plans with.
	 * `here`: the address of this page without a query. `keep`: what its query says besides the list, with `&`.
	 */
	let {
		item,
		facts,
		here,
		keep = '',
		dialogues,
		goes = null,
		boards,
		needs,
		page
	}: { item: ItemPage & WithheldTexts; facts: ItemFactsPage; here: string; keep?: string; dialogues: string[]; goes?: GoesOn | null; boards?: Snippet; /** What it takes, or the things that take it. */ needs?: Snippet<['own' | 'for']>; page: PageContext } = $props();
	flatten();
	/** The parts among the details say all that they know where they stand. */
	const SAID_THERE: FactKey[] = ['system-placement', 'system-footprint', 'system-dye', 'trade', 'cooperation', 'inspect', 'named'];
	const m = $derived(page.m);
	const s = $derived(m.screen);
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	for (const line of facts.certainty) if ('words' in line && !(line.about.length > 0 && line.about.every((key) => SAID_THERE.includes(key)))) aside()?.put(line.words, line.about.map((key) => titleOf(key)));
	// svelte-ignore state_referenced_locally
	const nameless = item.classification.filter((c) => !isNamed(c.label)).length;
	// svelte-ignore state_referenced_locally
	if (nameless > 0) aside()?.put(page.m.search.namelessCategories(nameless), [page.m.search.categories]);
	/** What the game does with it, and no file says. */
	// svelte-ignore state_referenced_locally
	const works = [...(item.sellMenu ? [page.m.sell] : []), ...(item.tradeMarks?.some((t) => t.giftMenu !== undefined) ? [page.m.recorded.marks] : [])];
	// svelte-ignore state_referenced_locally
	if (works.length > 0) aside()?.put(page.m.about.works, works);
	function titleOf(key: FactKey) {
		return key === 'way-none' ? page.m.acquisition : factTitle(key, page.m);
	}

	const about = $derived(aboutField(item, page));
	const goesPage = $derived(goes && pageContext(page.locale, page.m, goes.texts));
	const refOf = ({ type, id }: ItemPage): EntityRef => ({ type, id });
	const isSame = (a: Target, b: Target) => JSON.stringify(a) === JSON.stringify(b);
	const nameOf = (target: Target) => (target.state === 'resolved' ? (page.wordOf(target.ref)?.text ?? null) : null);
	/** The ways of a mount or an emote are all in the list of ways too. */
	const waysListed = $derived(
		[...(item.systems?.mount ?? []), ...(item.systems?.emote ?? [])]
			.flatMap((g) => g.acquisition ?? [])
			.every(({ value }) => (value ? value.every((w) => item.acquisition.some((g) => g.kind === w.method && g.rows.some((a) => isSame(a.via, w.via) && a.level === w.level))) : item.acquisition.length === 0))
	);
	const someOf = (claims: ItemLinks['moreUses']) => (claims ?? []).filter((c) => c.value);
	const lines = $derived(firstFacts(facts, item.kind, m));
	const isSaid = $derived(saidFirst(lines));
	/** What keeps one from selling it, if all of its settings say the same. */
	const sellHint = $derived.by(() => {
		const short = m.recorded.sellMenu.short;
		const said = new Set((item.sellMenu ?? []).map(({ claim: { value } }) => (value?.listed === false ? short.none : value?.listed && value.unlock?.of ? short[value.unlock.of] : null)));
		return said.size === 1 ? [...said][0]! : null;
	});
	/** From people: a level that one has reached, a quest that one has done, and what a level opens. */
	const GIVEN: readonly string[] = ['level_reward', 'quest_reward', 'level_unlock'];
	const madeOnly = $derived(isMadeOnly(item));
	/** Another way is known, so that "where to get it" is not what is open. */
	const someKnown = $derived(item.acquisition.some((g) => g.rows.some((r) => !r.gives && isKnown(r))));
	/** The ways of which something is known. That there are others is said among the details. What many of them cost can be the same long list. */
	const ways = $derived.by(() => {
		const groups = item.acquisition.flatMap((group) => {
			const known = group.rows.filter(isKnown);
			const own = known.filter((r) => !r.gives);
			const recipe = known.filter((r) => r.gives);
			const total = group.total - recipe.length;
			return [
				...(total > 0 ? [{ group, title: m.method[group.kind], total, isRecipe: false, rows: (GIVEN.includes(group.kind) ? countSame(own).map(({ one, count }): JoinedRow<(typeof own)[number]> => ({ row: one, count, twins: [] })) : joinRows(own, 'via', nameOf)).filter((r) => r.twins.length > 0 || !isSaid(r.row)) }] : []),
				// What buys the recipe is no way to the thing itself.
				...(recipe.length > 0 ? [{ group, title: m.item.recipe, total: recipe.length, isRecipe: true, rows: joinRows(recipe, 'via', nameOf) }] : [])
			];
		}).sort((a, b) => Number(a.isRecipe) - Number(b.isRecipe));
		const marks = listMarks(groups.flatMap((g) => g.rows.map(({ row }) => row.costs ?? [])));
		const said = lines.some((l) => l.words !== undefined);
		return groups
			.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, marks: marks.shift() })), /** Only its kind is known, and that does not stand above already. */ bare: !said && g.rows.length === 0 && !g.group.rows.some(isKnown), /** Of none of its prices a shop is known: said once, also where the price itself stands above. */ noShop: !g.isRecipe && g.group.rows.some((r) => r.anyShop) && g.group.rows.every((r) => r.gives || r.anyShop) }))
			.filter((g) => g.rows.length > 0 || g.bare || (madeOnly && g.group.kind === 'craft') || g.group.paging.pages > 1 || (g.group.kind === 'buy' && !g.isRecipe))
			// What nobody knows more of comes after what one can do.
			.sort((a, b) => Number(a.bare) - Number(b.bare));
	});
	const GET: readonly System[] = ['house', 'building', 'resource', 'harvestSource'];
	const USE: readonly System[] = ['offering', 'mount', 'emote'];
	const DETAILS: readonly System[] = ['placement', 'footprint', 'dye'];
	const hasGet = $derived(ways.length > 0 || someOf(item.moreSources).length > 0 || GET.some((g) => item.systems?.[g]) || !!item.openedBy?.length || !waysListed);
	const hasUse = $derived(item.uses.length > 0 || someOf(item.moreUses).length > 0 || USE.some((u) => item.systems?.[u]) || item.sell.length > 0 || !!item.instrument?.value || !!item.howToUse?.some((c) => c.value) || item.backlinks.some((b) => b.kind === 'repair' || b.kind === 'care') || !!goes?.takers.length);
	/** An offering has the preferences that the list of gifts has: they are said once, there. */
	const giftsBelow = $derived.by(() => {
		if (item.systems?.offering?.length !== 1) return null;
		const { suitability } = item.systems.offering[0]!;
		const gifts = item.uses.find((g) => g.kind === 'gift');
		if (suitability?.state !== 'confirmed_source' || suitability.reasons.length > 0 || !gifts || gifts.total > gifts.rows.length) return null;
		if (gifts.rows.some((u) => u.match === 'tags')) return null;
		const keysOf = (rows: { of: Target; preference: string }[]) => [...new Set(rows.map((r) => JSON.stringify([r.of, r.preference])))].sort().join();
		const offered = suitability.value.preferences.flatMap((p) => p.preferences.map((preference) => ({ of: p.recipient, preference })));
		return keysOf(offered) === keysOf(gifts.rows.map((u) => ({ of: u.target, preference: u.preference }))) ? `#${gifts.key}` : null;
	});
	/** Sizes, the ground it stands on, the colours: what one plans with. */
	const placed = $derived(lines.some((l) => l.key === 'place') ? [] : [...facts.first, ...facts.second].filter((f) => DETAILS.some((d) => f.key === `system-${d}`) && f.short.some((p) => p.kind !== 'open')));
	const classes = $derived(
		// The season stands with the resource, with what it does not mean.
		[...Map.groupBy(item.classification.filter((c) => c.kind !== 'season' || !item.systems?.resource?.length), (c) => c.kind)].map(([kind, all]) => ({ kind, labels: all.map((c) => c.label) }))
	);
	/** A class without a name says nothing beside the others. */
	function isNamed(label: Parameters<PageContext['labelOf']>[0]) {
		const word = page.labelOf(label);
		return 'text' in word && !word.nameless;
	}
	const looks = $derived(classes.map(({ kind, labels }) => ({ kind, labels: labels.filter(isNamed) })).filter((c) => c.labels.length > 0));
	const isWorn = $derived(!!item.kind && WORN.includes(item.kind));
	const hasPlace = $derived(isWorn || !!goes?.set || !!item.needs || !!item.said || !!item.plant || !!item.likedBy || placed.length > 0 || (!!item.kind && PLACED.includes(item.kind)));
	/** About a part that the game files say nothing of, so that the page does not have it. */
	const soldAt = $derived(seenOf(item, ['sold_here']));
	const seenElsewhere = $derived((item.seenInGame ?? []).filter((f) => isOfSystem(f.what) && !seenAt(f.what, item.systems)));

	const makes = $derived(item.makes?.rows ?? []);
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
	/** Then it is said once among the details. */
	const byCondition = ({ rows }: { rows: { match: string }[] }) => rows.length > 1 && rows.every((r) => r.match === 'tags');
	const sameOf = (target: Target, count: number) => [target.state === 'resolved' ? page.spokenOf(target.ref) : null, m.sameEntries(count)].filter(Boolean).join(' ');
	const amount = (quantity: Quantity, words: (amount: string) => string) => (quantity.state === 'given' ? words(quantityText(quantity, m)) : '');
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
	const tabs = $derived([
		...(hasGet ? [{ id: 'get', word: s.tabs.get, sign: signGet, body: get }] : []),
		...(hasUse ? [{ id: 'use', word: s.tabs.use, sign: signUse, body: use }] : []),
		...(hasPlace ? [{ id: 'place', word: isWorn ? s.tabs.wear : s.tabs.place, sign: isWorn ? signWear : signPlace, body: place }] : []),
		{ id: 'about', word: s.tabs.about, sign: signAbout, body: details }
	]);
</script>

{#snippet signGet()}<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M8 8V6.500a4 4 0 0 1 8 0V8h3l1 12.500H4L5 8zm1.800 0h4.400V6.500a2.200 2.200 0 0 0-4.400 0z" /></svg>{/snippet}
{#snippet signUse()}<svg viewBox="0 0 24 24"><path d="M14.500 3a5 5 0 0 1 4 1.200L15.500 7.200l1.300 1.300 3-3a5 5 0 0 1-6.300 6.300L6.800 19.500a2 2 0 0 1-2.800-2.800L11.200 9.500A5 5 0 0 1 14.500 3z" /></svg>{/snippet}
{#snippet signPlace()}<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M7 3h10v8h1.500a1.500 1.500 0 0 1 1.500 1.500V17h-2v4h-2.200v-4H8.200v4H6v-4H4v-4.500A1.500 1.500 0 0 1 5.500 11H7zm2 2v6h6V5z" /></svg>{/snippet}
{#snippet signWear()}<svg viewBox="0 0 24 24"><path d="M8 3 2.500 6.500 4.500 11 7 10v11h10V10l2.500 1 2-4.500L16 3c-.8 1.600-2.200 2.500-4 2.500S8.800 4.600 8 3z" /></svg>{/snippet}
{#snippet signAbout()}<svg viewBox="0 0 24 24"><path d="M5 4h14v2.300H5zm0 6.800h14v2.400H5zm0 6.900h9V20H5z" /></svg>{/snippet}

{#snippet heading(group: RelationGroup<string, unknown>, title: string)}
	<h3 id={group.key}>{title} {#if group.total > 1}<Digits text={`(${group.total})`} {page} />{/if}</h3>
{/snippet}
{#snippet pages(group: RelationGroup<string, unknown>, title: string)}
	<PageLinks paging={group.paging} label={title} hrefOf={(n) => `${here}?list=${group.key}&page=${n}${keep}#${group.key}`} {m} />
{/snippet}
<!-- `word`: of what is made, for those who hear the links alone. -->
{#snippet recipeLinks(id: string, word: Word)}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
	{#each recipesOf(id) as { ref } (ref.id)}<span class="also"><a href={page.pathOf(ref)}>{m.item.recipe}<span class="raw">: <span lang={languageOf(word, page.locale)}>{word.text}</span></span></a></span>{/each}
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/snippet}
<!-- Different things with one name. Each stays within reach. -->
{#snippet sameNamed(twins: JoinedRow<unknown>['twins'], recipes = false)}
	{#if twins.length > 0}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
		<p class="note">
			{s.twins(twins.length)}:
			{#each twins as { target }, i (target.ref.id)}{i > 0 ? m.search.between : ''}<a href={page.pathOf(target.ref)}>{s.other(i + 2)}</a>{#if recipes}{@render recipeLinks(target.ref.id, { text: s.other(i + 2), fallback: null, ours: true })}{/if}{/each}
		</p>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
{/snippet}

{#snippet wayRows(rows: (typeof ways)[number]['rows'], kind: string, title: string, noShop: boolean)}
	{#if rows.length > 0 && GIVEN.includes(kind)}
		{#each rows as { row, count }, i (i)}{#if count > 1}<Aside about={title} words={sameOf(row.via, count)} />{/if}{/each}
		<GivenWays rows={rows.map((r) => r.row)} {page}>
			{#snippet after(a)}
				{#each holdersOf(a) as { kind, target }, h (h)}{m.item.holder[kind]}: <TargetLink {target} {page} />{/each}
				{#if a.costs?.length}<Slots slots={a.costs} pictured {page} />{/if}
			{/snippet}
		</GivenWays>
	{:else if rows.length > 0}
		<ul class="ways">
			{#each rows as { row: a, count, twins, marks }, i (i)}
				<li>
					{#if count > 1}<Aside about={title} words={sameOf(a.via, count)} />{/if}
					{#each holdersOf(a) as { kind, target }, h (h)}{h > 0 ? m.search.between : ''}{m.item.holder[kind]}: <TargetLink {target} {page} />{:else}{#if a.via.state === 'resolved'}<ViaLink via={a.via} level={a.level} {page} />{:else if a.anyShop && !noShop}<span class="open">{m.item.shopOpen}</span>{/if}{/each}
					{#if a.level !== null}{m.level} {a.level}{/if}
					{#if a.quantity.state === 'given' && a.quantity.value !== 1}<Digits text={amount(a.quantity, m.item.gets)} {page} />{/if}
					{@render sameNamed(twins)}
					{#if a.costs}<Slots slots={a.costs} pictured {marks} {page} />{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet get()}
	{#if item.openedBy?.length}<OpenedBy fold claims={item.openedBy} {page} />{/if}
	{#if soldAt.length > 0}<Fold title={m.method.buy}><SeenAnswers facts={soldAt} {page} /></Fold>{/if}
	{#if ways.length > 0 || someOf(item.moreSources).length > 0}
		<Fold id="part-ways" title={m.acquisition}>
			{#each ways as { group, title, total, isRecipe, rows, bare, noShop } (title + group.key)}
				{#if bare}<p id={group.key}>{group.kind === 'reward_table' && ways.length === 1 && !someKnown ? s.whereOpen : s.onlyKind(title)}</p>
				{:else if madeOnly && rows.length === 0}<p id={group.key}>{s.madeOpen}</p>
				{:else}<h3 id={isRecipe ? `${group.key}-recipe` : group.key}>{title} {#if total > 1}<Digits text={`(${total})`} {page} />{/if}{#if noShop} <span class="open">{m.item.shopOpen}</span>{/if}</h3>{#if madeOnly}<p>{s.madeOpen}</p>{/if}{/if}
				{#each group.kind === 'buy' && !isRecipe ? (item.purchaseCondition ?? []) : [] as claim, i (i)}<ClaimState {claim} about={m.recorded.purchase} {page} />{/each}
				{#if byCondition(group)}<Aside words={m.item.allByCondition} />{/if}
				{#each openOf(group.rows, m) as words (words)}<Aside {words} />{/each}
				<!-- What surely gives it, and then what gives something of a group that it belongs to. -->
				{@render wayRows(rows.filter((r) => r.row.match !== 'tags'), group.kind, title, noShop)}
				{#if rows.some((r) => r.row.match === 'tags')}
					{#if !byCondition(group)}<Aside about={title} words={m.meetsCondition} />{/if}
					<h4>{m.possibleRewards}</h4>
					{@render wayRows(rows.filter((r) => r.row.match === 'tags'), group.kind, title, noShop)}
				{/if}
				<ListsWith entity={refOf(item)} way={group.kind === 'buy' && !isRecipe ? 'offer' : null} {page} />
				{#if !isRecipe}{@render pages(group, title)}{/if}
			{/each}
			<ItemLinkList claims={someOf(item.moreSources)} {page} />
		</Fold>
	{/if}
	{#if item.systems}<ItemSystems systems={item.systems} just={GET} seen={item} respawn={item.respawn ?? []} {waysListed} {giftsBelow} {page} />{/if}
{/snippet}

{#snippet use()}
	{#if goes && goesPage}<Goes {goes} dye={item.id} page={goesPage} />{/if}
	<ItemTexts {item} only="use" description={about ? (page.textOf(item, about)?.text ?? null) : null} {page} />
	{#if item.uses.length > 0 || someOf(item.moreUses).length > 0}
		<Fold id="part-uses" title={m.uses}>
			{#each item.uses as group (group.key)}
				{@render heading(group, m.use[group.kind])}
				{#if byCondition(group)}<Aside words={m.item.allByCondition} />{/if}
				{#if group.kind === 'craft' && item.makes}
					<Aside words={m.item.makes(item.makes.recipes, item.makes.buildings)} />
					{#if sharedTags}
						<div class="line">{m.item.sharedCondition}<Tags tags={sharedTags} inline {page} /></div>
					{:else if item.makes.rows.some((r) => r.condition?.kind === 'condition')}<Aside words={m.item.ownCondition} />{/if}
				{/if}
				<ul>
					{#each joinRows(group.rows.map((u) => ({ ...u, merchant: shownMerchant(u), made: group.kind === 'craft' ? madeWith(u.target) : [] })), 'target', nameOf) as { row: u, count, twins }, i (i)}
						<li>
							{#if count > 1}<Aside about={m.use[group.kind]} words={sameOf(u.target, count)} />{/if}
							{#if u.preference !== 'not_given'}{m.preference[u.preference]}:{/if}
							<TargetLink target={u.target} {page} />
							{#if u.use !== 'gift' && u.quantity.state === 'given'}<Digits text={amount(u.quantity, m.item.needs[u.use])} {page} />{/if}
							{#if u.purchaseQuantity.state === 'given'}<Digits text={amount(u.purchaseQuantity, m.item.forPieces)} {page} />{/if}
							{#if u.merchant.state === 'resolved'}{m.item.merchant}: <TargetLink target={u.merchant} {page} />{/if}
							{#if u.match === 'tags' && !byCondition(group)}({m.meetsCondition}){/if}
							{#each u.made as { kind, state, condition }, j (j)}
								{#if kind === 'building'}{m.item.building}{/if}
								{#if condition?.kind === 'choice'}
									{m.amongOptions(condition.options)}
								{:else if condition && 'tags' in condition && !(sharedTags && condition.kind === 'condition' && condition.tags?.length)}
									{#if condition.kind === 'target'}({m.conditional}){/if}
									<Tags tags={condition.tags} inline {page} />
								{/if}
								{#if state && state !== 'confirmed_source'}<ClaimState claim={{ state, reasons: [] }} {page} />{/if}
							{/each}
							{#if group.kind === 'craft' && u.target.state === 'resolved' && twins.length === 0}{@render recipeLinks(u.target.ref.id, page.wordOf(u.target.ref) ?? { text: m.unknown, fallback: null, ours: true })}{/if}
							{@render sameNamed(twins, group.kind === 'craft')}
						</li>
					{/each}
				</ul>
				<ListsWith entity={refOf(item)} way={listWith(group)} {page} />
				{@render pages(group, m.use[group.kind])}
			{/each}
			<ItemLinkList claims={someOf(item.moreUses)} {page} />
		</Fold>
	{/if}
	{#if item.systems}<ItemSystems systems={item.systems} just={USE} seen={item} {waysListed} {giftsBelow} {page} />{/if}
	{@render needs?.('for')}
	{#if item.sell.length > 0}
		<Fold id="part-sell" title={m.sell}>
			{#each countSame(item.sell) as { one }, i (i)}<Slots slots={one} pictured {page} />{/each}
			{#if sellHint}<p class="hint" data-part="sell-hint"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M7 10V7.500a5 5 0 0 1 10 0V10h1.500v11h-13V10zm2.200 0h5.600V7.500a2.800 2.800 0 0 0-5.600 0z" /></svg>{sellHint}</p>{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
			<p class="links"><a href="/{page.locale}/{viewById('G06').path}?list=sales">{m.filter.toList(m.systems.sections.sales)}</a></p>
		</Fold>
	{/if}
	{#if item.instrument?.value}
		<Fold id="part-prefers" title={m.songs.prefers}>
			<ol>{#each item.instrument.value.parts as part, i (i)}<li>{m.songs.part[part]}</li>{/each}</ol>
			<Aside words={m.songs.prefersNote} />
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
			<p class="links"><a href="/{page.locale}/{viewById('I01V').path}{SONGS}">{m.songs.list}</a></p>
		</Fold>
	{/if}
{/snippet}

{#snippet place()}
	{#if goes && goesPage}<Goes {goes} page={goesPage} />{/if}
	<dl class="values">
		{#each placed as fact (fact.key)}
			<div><dt>{factTitle(fact.key, m)}</dt><dd><Pieces pieces={fact.short} small={{}} more="#tab-about" {page} /></dd></div>
		{/each}
		{#each looks as { kind, labels } (kind)}<div><dt>{m.search.kinds[kind]}</dt><dd><Labels {labels} {page} /></dd></div>{/each}
	</dl>
	{@render needs?.('own')}
	{@render boards?.()}
{/snippet}

{#snippet details()}
	<SayAll>
		{#if item.song}<SongFine {item} {page} />{/if}
		<!-- Above it has two lines at most. -->
		{#if about}<Fold title={m.description}><RecordText of={item} field={about} {page} /></Fold>{/if}
		<ItemTexts {item} only="look" description={about ? (page.textOf(item, about)?.text ?? null) : null} {page} />
		<Fold id="part-limit" title={[...(looks.length > 0 ? [m.search.categories] : []), m.item.limitTitle].join(m.search.between)}>
			{#if looks.length > 0}
				<ul class="plain">{#each looks as { kind, labels } (kind)}<li>{m.search.kinds[kind]}: <Labels {labels} {page} /></li>{/each}</ul>
			{/if}
			<ItemLimit {item} {page} />
			<InferredAnswers facts={item.inferredFromGame} {page} />
		</Fold>
		<ItemMarks {item} {page} />
		{#if item.sellMenu}<Fold title={m.sell}><SellMenu menu={item.sellMenu} {page} /></Fold>{/if}
		{#if item.systems}<ItemSystems systems={item.systems} just={DETAILS} seen={item} {page} />{/if}
		{#if seenElsewhere.length > 0}<Fold title={m.seen.title}><SeenAnswers facts={seenElsewhere} {page} /></Fold>{/if}
		<Backlinks fold entity={item} {pages} {heading} {dialogues} {page} />
	</SayAll>
	{#if !hasUse}<Aside about={m.uses} words={s.noUse} />{/if}
	{#if !hasPlace}{@render boards?.()}{/if}
	<AboutPage bare {page} />
{/snippet}

<GameTabs label={s.tabs.label} {tabs} />

<style>
	h3 {
		margin: 0.6rem 0 0.2rem;
		font-size: 1rem;
	}
	ul {
		margin-block: 0.25rem;
	}
	.plain,
	.ways {
		list-style-type: '';
		padding: 0;
	}
	.open {
		font-size: 0.8125rem;
		font-weight: normal;
		color: var(--quiet);
	}
	.hint {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0.25rem 0;
	}
	.hint svg {
		flex: none;
		width: 1.1rem;
		height: 1.1rem;
		fill: currentcolor;
	}
	.also {
		margin-inline-start: 0.5rem;
	}
	.values {
		display: grid;
		gap: 0.5rem;
		margin: 0.25rem 0 1rem;
	}
	.values div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		align-items: baseline;
	}
	.values dt {
		font-size: 0.8125rem;
		font-weight: normal;
		color: var(--quiet);
	}
	.values dd {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.75rem;
		margin: 0;
	}
</style>
