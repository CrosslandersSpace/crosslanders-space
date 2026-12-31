<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Tile } from '../../book/tile.ts';
	import { bookWords } from '../../book/words.ts';
	import { quantityText } from '../../display.ts';
	import type { Acquisition, Quantity, Target } from '../../contracts/web.ts';
	import type { ItemLink } from '../../contracts/item-links.ts';
	import type { Claim } from '../../contracts/systems.ts';
	import { collectDoubts, flatten } from '../../doubts.ts';
	import { aboutField } from '../../gaps.ts';
	import { setGivers } from '../../givers.ts';
	import { NEED_GOALS } from '../../contracts/item-needs.ts';
	import { giftsWith, hasAllWays, isKnown } from '../../item-brief.ts';
	import { factTitle, itemFacts, openOf, type FactKey } from '../../item-facts.ts';
	import { pageContext, type PageContext } from '../../page-context.ts';
	import { setPictures } from '../../pictured.ts';
	import type { Picture } from '../../server/assets/shown.ts';
	import type { Goes } from '../../server/read-model/goes.ts';
	import type { ItemContent, RelationGroup } from '../../server/read-model/read.ts';
	import AboutPage from '../AboutPage.svelte';
	import Backlinks from '../Backlinks.svelte';
	import GivenWays from '../GivenWays.svelte';
	import InferredAnswers from '../InferredAnswers.svelte';
	import ItemLimit from '../ItemLimit.svelte';
	import ItemLinkList from '../ItemLinkList.svelte';
	import ItemMarks from '../ItemMarks.svelte';
	import Digits from '../Digits.svelte';
	import GameText from '../GameText.svelte';
	import Pieces from '../Pieces.svelte';
	import SayAll from '../SayAll.svelte';
	import ItemSystems from '../ItemSystems.svelte';
	import ItemTexts from '../ItemTexts.svelte';
	import Labels from '../Labels.svelte';
	import OpenedBy from '../OpenedBy.svelte';
	import PageLinks from '../PageLinks.svelte';
	import PlantLikes from '../PlantLikes.svelte';
	import RecordText from '../RecordText.svelte';
	import SeenAnswers from '../SeenAnswers.svelte';
	import SellMenu from '../SellMenu.svelte';
	import Slots from '../Slots.svelte';
	import SongFine from '../SongFine.svelte';
	import TargetLink from '../TargetLink.svelte';
	import ViaLink from '../ViaLink.svelte';
	import Giver from '../Giver.svelte';
	import Tiles from './Tiles.svelte';

	/**
	 * All about a thing at once, beside its picture and what is short to say of it: pictures and numbers in cards. What is open
	 * or where something is from stands closed at the end.
	 */
	let { content, goes, dialogues, small, faces, address, page }: { content: ItemContent; goes: Goes | null; dialogues: string[]; small: Record<string, Picture>; faces: Record<string, Picture>; /** Its page in the book. null: the book has no place for it. */ address: string | null; page: PageContext } = $props();
	const doubts = collectDoubts();
	flatten();
	setPictures(() => small);
	setGivers(() => ({ givers: content.givers ?? {}, faces }));
	// Pages are made once, on the server.
	/* svelte-ignore state_referenced_locally */
	const item = content.entity;
	/* svelte-ignore state_referenced_locally */
	const { m } = page;
	const here = $derived(resolve('/[locale]/book/whole/[id]', { locale: page.locale, id: item.id }));
	/* svelte-ignore state_referenced_locally */
	const facts = itemFacts(item, page);
	for (const line of facts.certainty) if ('words' in line) doubts.put(line.words, line.about.map((key) => (key === 'way-none' ? m.acquisition : factTitle(key, m))));

	/* svelte-ignore state_referenced_locally */
	const about = aboutField(item, page);
	/* svelte-ignore state_referenced_locally */
	const goesPage = goes && pageContext(page.locale, m, goes.texts);
	const times = (quantity: Quantity) => (quantity.state === 'given' && quantity.value !== 1 ? quantityText(quantity, m) : '');
	/** So many tiles take the whole width, below the others. */
	const LONG = 24;
	/** More rows than this may go on in the next column. */
	const FEW = 6;
	/* svelte-ignore state_referenced_locally */
	const { words, lang } = bookWords(page.locale);
	const useTitles: Partial<Record<string, string>> = { craft: words.madeOfIt, buy: words.boughtWithIt };

	// ——— How to get it ———
	/** From people: a level that one has reached, a quest that one has done, and what a level opens. */
	const GIVEN: readonly string[] = ['level_reward', 'quest_reward', 'level_unlock'];
	const isRecipe = (r: Acquisition) => r.gives === 'recipe';
	const ways = item.acquisition.flatMap((group) => {
		for (const words of openOf(group.rows, m)) doubts.put(words, [m.method[group.kind]]);
		// A price without a seller stands among what is short to say, and so does what it is made of.
		const known = group.rows.filter((r) => isKnown(r) && (r.via.state === 'resolved' || r.level !== null || !!r.holders?.length) && !(r.via.state === 'resolved' && r.via.ref.type === 'recipe' && group.kind === 'craft'));
		return ([[false, m.method[group.kind]], [true, m.item.recipe]] as const).flatMap(([recipe, title]) => {
			const rows = known.filter((r) => isRecipe(r) === recipe);
			return rows.length > 0 ? [{ group, title, rows }] : [];
		});
	});

	// ——— What it is for ———
	const isTile = (l: ItemLink) => l.target?.state === 'resolved' && !l.choice && !l.tags && !l.colours && l.level === undefined && !l.list && l.published === undefined && l.entries === undefined;
	/** Anything that is so and so. */
	const isAny = (l: ItemLink) => !l.target && !l.choice && !!l.tags && !l.colours && !l.entries;
	const nameOf = (target: Target) => (target.state === 'resolved' ? page.nameOf(target.ref) : null);
	const amountOf = (l: ItemLink) => (l.quantity === undefined ? '' : `×${l.quantity}`);
	const linkTiles = (claims: Claim<ItemLink[]>[] | null | undefined, said: Tile[] = []) =>
		[...Map.groupBy((claims ?? []).flatMap((c) => c.value ?? []).filter((l) => isTile(l) || isAny(l)), (l) => l.kind)].map(([kind, all]) => ({
			title: m.itemLinks.kind[kind],
			any: [...new Map(all.filter(isAny).map((l) => [JSON.stringify(l), { labels: l.tags!.filter((t) => t.role !== 'no'), amount: amountOf(l) }])).values()],
			// What the list of things that are made of it has already is not said again.
			tiles: eachOnce(all.filter(isTile).map((l): Tile => ({ target: l.target!, amount: amountOf(l) }))).filter((t) => !said.some((o) => nameOf(o.target) === nameOf(t.target) && o.amount === t.amount))
		})).filter((g) => g.tiles.length + g.any.length > 0);
	const linksLeft = (claims: Claim<ItemLink[]>[] | null | undefined) => (claims ?? []).flatMap((c) => { const value = (c.value ?? []).filter((l) => !isTile(l) && !isAny(l)); return value.length > 0 ? [{ ...c, value } as Claim<ItemLink[]>] : []; });
	function eachOnce(tiles: Tile[]): Tile[] {
		return [...new Map(tiles.map((t) => [JSON.stringify(t), t])).values()];
	}
	const uses = item.uses.filter((g) => g.kind !== 'gift').map((group) => ({
		group,
		// The same price at several places is one tile with all of them.
		tiles: [...Map.groupBy(group.rows.filter((u) => u.target.state === 'resolved'), (u) => JSON.stringify([u.target, u.quantity])).values()].map((all): Tile => ({
			target: all[0]!.target,
			amount: times(all[0]!.quantity),
			at: [...new Map(all.flatMap((u) => (u.merchant.state === 'resolved' ? [[u.merchant.ref.id, u.merchant]] : []))).values()]
		}))
	})).filter((u) => u.tiles.length > 0);
	const gifts = item.uses.filter((g) => g.kind === 'gift').flatMap((group) => [...Map.groupBy(group.rows, (u) => u.preference)].map(([preference, rows]) => ({ group, title: preference === 'not_given' ? m.use.gift : m.preference[preference], tiles: eachOnce(rows.map((u): Tile => ({ target: u.target }))) })));
	const sold = [...new Map(item.sell.map((slots) => [JSON.stringify(slots), slots])).values()];

	// ——— What it is ———
	const classes = [...Map.groupBy(item.classification, (c) => c.kind)].flatMap(([kind, all]) => {
		const labels = all.map((c) => c.label).filter((l) => { const word = page.labelOf(l); return 'text' in word && !word.nameless; });
		return labels.length > 0 ? [{ kind, labels }] : [];
	});
	const seen = item.seenInGame ?? [];
	const [sources, moreUses] = [item.moreSources, item.moreUses];
	/** Of these the short form is enough, and the long one stands at the end. */
	const SHORT: FactKey[] = ['system-footprint', 'system-placement', 'system-dye', 'limit', 'trade'];
	const short = [...facts.first, ...facts.second, ...facts.folded].filter((f) => SHORT.includes(f.key) && f.short.some((p) => p.kind !== 'open'));
	const firstDyes = eachOnce((item.systems?.dye ?? []).flatMap((d): Tile[] => (d.first?.value ? [{ target: d.first.value }] : [])));
	/** What takes the thing when it is mended or cared for, and all others that name it. */
	const isTaken = (kind: string) => kind === 'repair' || kind === 'care';
	const taken = item.backlinks.filter((b) => isTaken(b.kind)).map((group) => ({ group, title: m.needs[group.kind === 'repair' ? 'repair' : 'care'], tiles: group.rows.map(({ ref }): Tile => ({ target: { state: 'resolved', ref } })) }));
	const naming = { ...item, backlinks: item.backlinks.filter((b) => !isTaken(b.kind)) };
	const needs = NEED_GOALS.flatMap((goal) => (item.needs ?? []).filter((n) => n.goal === goal).map(({ slots }) => ({ title: m.needs.goal[goal], slots })));
	const asTarget = (things: { target: Target }[]): Tile[] => things.map(({ target }) => ({ target }));
</script>

{#snippet pages(group: RelationGroup<string, unknown>, title: string)}
	<PageLinks paging={group.paging} label={title} hrefOf={(n) => `${here}?list=${group.key}&page=${n}#${group.key}`} {m} />
{/snippet}
{#snippet linked({ title, tiles, any }: ReturnType<typeof linkTiles>[number])}
	<section>
		<h2>{title}</h2>
		<Tiles {tiles} {page} />
		{#each any as { labels, amount }, i (i)}<p><Labels {labels} conditions {page} /> <b>{amount}</b></p>{/each}
	</section>
{/snippet}
{#snippet heading(group: RelationGroup<string, unknown>, title: string)}<h3 id={group.key}>{title}</h3>{/snippet}

<div class="whole" data-whole-of={item.id} data-address={address} lang={page.locale}>
	{#if about}<div class="said"><RecordText of={item} field={about} {page} /></div>{/if}
	<div class="parts">
		{#if item.openedBy?.length}<section><OpenedBy fold claims={item.openedBy} {page} /></section>{/if}
		{#each ways as { group, title, rows } (title + group.key)}
			<section id={title === m.item.recipe ? undefined : group.key} class={{ flows: rows.length > FEW }}>
				<h2>{title}</h2>
				{#if GIVEN.includes(group.kind)}
					<GivenWays {rows} {page}>{#snippet after(a)}{#if a.costs?.length}<Slots slots={a.costs} pictured {page} />{/if}{/snippet}</GivenWays>
				{:else}
					<ul class="offers">
						{#each rows as row, i (i)}
							<li>
								<div class="who">
									{#each row.holders ?? [] as { target }, h (h)}<TargetLink {target} {page} />{/each}
									{#if row.via.state === 'resolved'}
										{#if row.via.ref.type === 'character'}<Giver who={row.via} face={faces[row.via.ref.id] ?? null} {page} />{:else}<ViaLink via={row.via} level={row.level} {page} />{/if}
									{/if}
									{#if row.level !== null}<small>{m.level} {row.level}</small>{/if}
									{#if times(row.quantity)}<b>{times(row.quantity)}</b>{/if}
								</div>
								{#if row.costs?.length}<Slots slots={row.costs} pictured {page} />{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if title !== m.item.recipe}{@render pages(group, title)}{/if}
			</section>
		{/each}
		{#each linkTiles(sources) as g (g.title)}{@render linked(g)}{/each}
		{#if linksLeft(sources).length > 0}<section class="lines"><ItemLinkList claims={linksLeft(sources)} {page} /></section>{/if}
		{#if goes?.set && goesPage}<section class={{ long: goes.set.things.length > LONG }}><h2>{m.screen.sameSet}</h2><Tiles tiles={asTarget(goes.set.things)} page={goesPage} /></section>{/if}
		{#each uses as { group, tiles } (group.key)}
			<section id={group.key} class={{ long: tiles.length > LONG }}><h2 lang={useTitles[group.kind] ? lang : undefined}>{useTitles[group.kind] ?? m.use[group.kind]} <small><Digits text={String(group.total)} {page} /></small></h2><Tiles {tiles} {page} />{@render pages(group, m.use[group.kind])}</section>
		{/each}
		{#each gifts as { group, title, tiles } (title)}<section><h2>{title}</h2><Tiles {tiles} {page} />{@render pages(group, title)}</section>{/each}
		{#if goes && goesPage}{#each goes.takers as { kind, total, things } (kind)}<section class={{ long: things.length > LONG }}><h2>{m.screen.takers}: {m.item.kinds[kind]} <small>{total}</small></h2><Tiles tiles={asTarget(things)} page={goesPage} /></section>{/each}{/if}
		{#each linkTiles(moreUses, uses.flatMap((u) => u.tiles)) as g (g.title)}{@render linked(g)}{/each}
		{#if linksLeft(moreUses).length > 0}<section class="lines"><ItemLinkList claims={linksLeft(moreUses)} {page} /></section>{/if}
		{#if sold.length > 0}<section><h2>{m.sell}</h2>{#each sold as slots, i (i)}<Slots {slots} pictured {page} />{/each}{#if item.sellMenu}<SellMenu menu={item.sellMenu} {page} />{/if}</section>{/if}
		{#each taken as { group, title, tiles } (group.key)}<section id={group.key} class={{ long: tiles.length > LONG }}><h2>{title} <small>{group.total}</small></h2><Tiles {tiles} {page} />{@render pages(group, title)}</section>{/each}
		{#each needs as { title, slots }, i (i)}<section><h2>{title}</h2><Slots {slots} pictured {page} /></section>{/each}
		{#if item.plant}<section class="lines"><PlantLikes {item} choices={[]} {small} {page} /></section>
		{:else if item.likedBy}<section><h2>{m.plants.likedBy}</h2><Tiles tiles={item.likedBy.examples.map((target) => ({ target }))} {page} />{#if item.likedBy.total > item.likedBy.examples.length}<small>{m.screen.andOthers}</small>{/if}</section>{/if}
		{#if firstDyes.length > 0}<section><h2>{m.details.first}</h2><Tiles tiles={firstDyes} {page} /></section>{/if}
		{#if item.instrument?.value}<section><h2>{m.songs.prefers}</h2><ol>{#each item.instrument.value.parts as part, i (i)}<li>{m.songs.part[part]}</li>{/each}</ol></section>{/if}
		{#if item.systems}<section class="lines"><ItemSystems systems={item.systems} just={['house', 'building', 'harvestSource', 'offering', 'mount', 'emote']} seen={item} waysListed={hasAllWays(item)} giftsBelow={giftsWith(item)} {page} /></section>{/if}
		{#if item.song}<section class="lines"><SongFine {item} {page} /></section>{/if}
		<section class="lines">
			<h2>{m.screen.tabs.about}</h2>
			<dl>
				{#each classes as { kind, labels } (kind)}<div><dt>{m.search.kinds[kind]}</dt><dd><Labels {labels} {page} /></dd></div>{/each}
				{#each short as { key, short: pieces } (key)}<div><dt>{factTitle(key as Exclude<FactKey, 'way-none'>, m)}</dt><dd><Pieces {pieces} {small} more="#part-all" {page} /></dd></div>{/each}
			</dl>
			{#each item.said ?? [] as label, i (i)}<p><GameText word={page.labelOf(label)} {page} /></p>{/each}
			{#if item.sellMenu && sold.length === 0}<SellMenu menu={item.sellMenu} {page} />{/if}
			<ItemTexts {item} description={about ? (page.textOf(item, about)?.text ?? null) : null} {page} />
		</section>
		<section class="lines"><Backlinks fold entity={naming} {pages} {heading} {dialogues} {page} /></section>
	</div>
	<AboutPage {page}>
		<!-- The long forms, each with how sure it is and where that is from. -->
		<div id="part-all" class="lines">
			<SayAll>
				<ItemLimit {item} {page} />
				<InferredAnswers facts={item.inferredFromGame} {page} />
				<ItemMarks {item} {page} />
				{#if item.systems}<ItemSystems systems={item.systems} just={['placement', 'footprint', 'dye', 'resource']} seen={item} respawn={item.respawn ?? []} {page} />{/if}
				{#if seen.length > 0}<SeenAnswers facts={seen} {page} />{/if}
			</SayAll>
		</div>
	</AboutPage>
</div>

<style>
	.whole {
		font-weight: 400;
		line-height: 1.45;
	}
	.said {
		margin-bottom: 0.8rem;
		font-size: 1.05rem;
		font-weight: 700;
	}
	.said :global(p) {
		margin: 0;
	}
	/* As many beside each other as there is room for; what belongs together stays together as far as it can. */
	.parts {
		columns: 21rem;
		column-gap: 1rem;
	}
	.parts > section {
		margin-bottom: 1rem;
		padding: 0.7rem 1rem 0.6rem;
		border-radius: 1.2rem;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
		background: var(--card, var(--button));
	}
	.parts > section:not(.flows) {
		break-inside: avoid;
	}
	.parts > .long {
		column-span: all;
		margin-top: 1rem;
	}
	/* A part that has nothing to say of this thing. */
	.parts > section:not(:has(*)) {
		display: none;
	}
	.whole :global(h2) {
		break-after: avoid;
		margin: 0 0 0.3rem;
		font-size: 1.15rem;
	}
	.whole :global(h2 small) {
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--quiet);
	}
	.whole :global(:is(h3, .flat .flat h2)) {
		margin: 0.6rem 0 0.2rem;
		font-size: 0.9375rem;
	}
	.lines :global(.flat + .flat) {
		margin-top: 0.8rem;
	}
	.lines :global(p) {
		margin: 0.2rem 0;
	}
	.offers {
		display: grid;
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	.offers > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.2rem 0.8rem;
		padding: 0.3rem 0.6rem;
		border-radius: 0.8rem;
		background: var(--page, var(--button));
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2rem 0.6rem;
	}
	.parts :global(li),
	dl div {
		break-inside: avoid;
	}
	dl {
		display: grid;
		gap: 0.2rem;
		margin: 0 0 0.4rem;
	}
	dl div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
	}
	dt {
		color: var(--quiet);
	}
	dd {
		margin: 0;
	}
	.whole :global(a) {
		overflow-wrap: anywhere;
	}
</style>
