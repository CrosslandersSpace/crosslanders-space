<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Tile } from '../../book/tile.ts';
	import { waysOf } from '../../book/ways.ts';
	import type { BookLevel, BookSeller } from '../../book/make.ts';
	import type { BookPlace, Making } from '../../contracts/book.ts';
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
	import { factTitle, isStandIn, itemFacts, openOf, type FactKey } from '../../item-facts.ts';
	import { pageContext, type PageContext } from '../../page-context.ts';
	import { setPictures } from '../../pictured.ts';
	import type { Picture } from '../../server/assets/shown.ts';
	import type { Better } from '../../server/book-whole.ts';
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
	let { content, goes, better = null, making = null, dialogues, small, faces, address, where = [], stars = 0, isGesture = false, page }: { content: ItemContent; goes: Goes | null; /** Of a tool. */ better?: Better | null; making?: Making | null; dialogues: string[]; small: Record<string, Picture>; faces: Record<string, Picture>; /** Its page in the book. null: the book has no place for it. */ address: string | null; /** Where it can stand. */ where?: BookPlace[]; /** How rare it is, as the game draws it. */ stars?: number; /** A gesture or a title. */ isGesture?: boolean; page: PageContext } = $props();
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
	/** So many ways to make it stand open. */
	const MADE = 6;
	/* svelte-ignore state_referenced_locally */
	const { words, lang } = bookWords(page.locale);
	const useTitles: Partial<Record<string, string>> = { craft: words.madeOfIt, buy: words.boughtWithIt };

	// ——— How to get it ———
	const isRecipe = (r: Acquisition) => r.gives === 'recipe';
	const ways = waysOf(item);
	const { buy, recipe, levels } = ways;
	/** A tool is not made: it gets better. */
	/* svelte-ignore state_referenced_locally */
	const isMade = !better && making !== 'never';
	/* svelte-ignore state_referenced_locally */
	const made = isMade && making !== 'each' ? ways.made : [];
	const benches = isMade ? ways.benches : [];
	/** One way at the station of a festival, and one at all others. */
	const byStation = made.some((r) => r.ownStation) && made.length === 2;
	/* svelte-ignore state_referenced_locally */
	const betterPage = better && pageContext(page.locale, m, better.texts);
	const isHere = (target: Target | undefined) => target?.state === 'resolved' && target.ref.id === item.id;
	const others = item.acquisition.flatMap((group) => {
		for (const words of openOf(group.rows, m)) doubts.put(words, [m.method[group.kind]]);
		const known = group.rows.filter((r) => !isRecipe(r) && isKnown(r) && (r.via.state === 'resolved' || r.level !== null || !!r.holders?.length));
		return group.kind === 'buy' || group.kind === 'craft' || known.length === 0 ? [] : [{ group, title: m.method[group.kind], rows: known }];
	});
	/** By these it can be had, and nothing says yet from whom or for what. */
	const unknown = item.acquisition.filter((g) => {
		const own = g.rows.filter((r) => !isRecipe(r) && !isStandIn(r, item.kind));
		return own.length > 0 && !(g.kind === 'craft' && (!isMade || making === 'each')) && !(g.kind === 'buy' ? buy.length > 0 : g.kind === 'craft' ? made.length + benches.length > 0 : others.some((o) => o.group === g));
	});
	const character = (id: string): Target => ({ state: 'resolved', ref: { type: 'character', id } });
	const nameOfThe = (id: string) => page.nameOf({ type: 'character', id }) ?? `#${id}`;
	const questOf = (id: string) => page.nameOf({ type: 'quest', id });
	const noteOf = ({ who, opening: o, turns, quest, once }: BookSeller) => [
		...(o === undefined ? [] : typeof o === 'string' ? [words.opens[o]] : 'home' in o ? [words.opens.home.replace('{n}', String(o.home))] : [(o.who === who ? words.opens.friend : words.opens.with.replace('{who}', nameOfThe(o.who))).replace('{n}', String(o.friend))]),
		...(quest && questOf(quest) ? [words.addedBy.replace('{quest}', questOf(quest)!)] : []),
		...(once ? [words.once] : []),
		...(turns ? [words.turns] : [])
	];
	const levelOf = (l: BookLevel) => ('home' in l ? words.levelOf.home : 'who' in l ? words.levelOf.who.replace('{who}', nameOfThe(l.who)) : words.levelOf.of.replace('{who}', page.nameOf({ type: 'progression', id: l.of }) ?? `#${l.of}`)).replace('{n}', String(l.level));

	// ——— What it is for ———
	const isTile = (l: ItemLink) => l.target?.state === 'resolved' && !l.choice && !l.tags && !l.colours && l.level === undefined && !l.list && l.published === undefined && l.entries === undefined;
	/** Anything that is so and so. */
	const isAny = (l: ItemLink) => !l.target && !l.choice && !!l.tags && !l.colours && !l.entries;
	const nameOf = (target: Target) => (target.state === 'resolved' ? page.nameOf(target.ref) : null);
	const amountOf = (l: ItemLink) => (l.quantity === undefined ? '' : `×${l.quantity}`);
	const linkTiles = (claims: Claim<ItemLink[]>[] | null | undefined, said: Tile[] = []) =>
		[...Map.groupBy((claims ?? []).flatMap((c) => c.value ?? []).filter((l) => isTile(l) || isAny(l)), (l) => l.kind)].map(([kind, all]) => ({
			kind,
			title: m.itemLinks.kind[kind],
			any: [...new Map(all.filter(isAny).map((l) => [JSON.stringify(l), { labels: l.tags!.filter((t) => t.role !== 'no'), amount: amountOf(l) }])).values()],
			// What the list of things that are made of it has already is not said again.
			// That a thing is for itself says nothing.
			tiles: eachOnce(all.filter((l) => isTile(l) && !isHere(l.target)).map((l): Tile => ({ target: l.target!, amount: amountOf(l) }))).filter((t) => !said.some((o) => nameOf(o.target) === nameOf(t.target) && o.amount === t.amount))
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
	/** The words that the game shows stand below the name already. */
	const classes = [...Map.groupBy(item.classification.filter((c) => c.kind !== 'shown_term'), (c) => c.kind)].flatMap(([kind, all]) => {
		const labels = all.map((c) => c.label).filter((l) => { const word = page.labelOf(l); return 'text' in word && !word.nameless; });
		return labels.length > 0 ? [{ kind, labels }] : [];
	});
	const seen = item.seenInGame ?? [];
	const [sources, moreUses] = [item.moreSources, item.moreUses];
	/** Of these the short form is enough, and the long one stands at the end. */
	// Nobody gathers gestures or titles: how many one can carry helps no reader.
	/* svelte-ignore state_referenced_locally */
	const SHORT: FactKey[] = ['system-footprint', 'system-placement', 'system-dye', ...(isGesture ? [] : ['limit' as const]), 'trade'];
	const short = [...facts.first, ...facts.second, ...facts.folded].filter((f) => SHORT.includes(f.key) && f.short.some((p) => p.kind !== 'open'));
	/** Nothing at all says how a gesture comes to the player. That is said, as in the quick view. */
	/* svelte-ignore state_referenced_locally */
	const isWayOpen = isGesture && !item.openedBy?.length && [buy, made, benches, recipe, levels, others, unknown, linkTiles(sources), linksLeft(sources)].every((list) => list.length === 0);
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
	<div class="line">
		<h3>{title}</h3>
		<div><Tiles {tiles} {page} />{#each any as { labels, amount }, i (i)}<p><Labels {labels} conditions {page} /> <b>{amount}</b></p>{/each}</div>
	</div>
{/snippet}
{#snippet madeOf(row: Acquisition, i: number)}
	<li><div class="who"><span {lang}>{byStation ? words.stations[row.ownStation ? 'own' : 'other'] : `${words.materials}${made.length > 1 ? ` ${i + 1}` : ''}`}</span>{#if times(row.quantity)}<b>{times(row.quantity)}</b>{/if}</div><Slots slots={row.costs ?? []} pictured {page} /></li>
{/snippet}
{#snippet sellerOf(seller: BookSeller, nameless: string)}
	{#if seller.who !== undefined}<Giver who={character(seller.who) as Extract<Target, { state: 'resolved' }>} face={faces[seller.who] ?? null} {page} />
	{:else if seller.thing !== undefined}<TargetLink target={{ state: 'resolved', ref: { type: 'item', id: seller.thing } }} {page} />
	{:else}<span {lang}>{nameless}</span>{/if}
	{#each noteOf(seller) as note (note)}<small class="note" {lang}>{note}</small>{/each}
{/snippet}
{#snippet heading(group: RelationGroup<string, unknown>, title: string)}<h3 id={group.key}>{title}</h3>{/snippet}

<div class="details" data-whole-of={item.id} data-address={address} lang={page.locale}>
	{#if about}<div class="said"><RecordText of={item} field={about} {page} /></div>{/if}
	{#if !isGesture || classes.length + where.length + short.length > 0}<section class="part basic" data-group="basic">
		<h2 class="raw" {lang}>{words.titles.basic}</h2>
		<dl class="facts-of">
			{#each classes as { kind, labels } (kind)}<div><dt>{m.search.kinds[kind]}</dt><dd>{#if kind === 'rarity' && stars > 0}<span class="stars" aria-hidden="true">{'★'.repeat(stars)}</span> {/if}<Labels {labels} {page} /></dd></div>{/each}
			{#if where.length > 0}<div {lang}><dt>{words.where}</dt><dd class="stands">{#each where as p (p)}<span><span class="sign" data-sign={p} aria-hidden="true"></span> {words.places[p]}</span>{/each}</dd></div>{/if}
			{#each short as { key, short: pieces } (key)}<div><dt>{factTitle(key as Exclude<FactKey, 'way-none'>, m)}</dt><dd><Pieces {pieces} {small} more="#part-all" {page} /></dd></div>{/each}
		</dl>
	</section>{/if}
	<div class="columns">
		<section class="part" data-group="get">
			<h2 {lang}>{words.titles.get}</h2>
			{#if isWayOpen}<div class="line wide"><p class="open" {lang}>{words.unknownWay}</p></div>{/if}
			{#if item.openedBy?.length}<div class="line wide"><OpenedBy fold claims={item.openedBy} {page} /></div>{/if}
			{#if buy.length > 0}
				<div class="line" id="buy">
					<h3>{m.method.buy}</h3>
					<ul class="offers">
						{#each buy as { row, seller, costs }, i (i)}
							<li>
								<div class="who">
									{#each row?.holders ?? [] as { target }, h (h)}<TargetLink {target} {page} />{/each}
									{#if seller}{@render sellerOf(seller, words.machine)}
									{:else if row?.via.state === 'resolved'}{#if row.via.ref.type === 'character'}<Giver who={row.via} face={faces[row.via.ref.id] ?? null} {page} />{:else}<ViaLink via={row.via} level={row.level} {page} />{/if}
									{:else if !row?.holders?.length}<span {lang}>{words.price}</span>{/if}
									{#if row && row.level !== null}<small>{m.level} {row.level}</small>{/if}
									{#if row && times(row.quantity)}<b>{times(row.quantity)}</b>{/if}
								</div>
								{#if costs?.length}<Slots slots={costs} pictured {page} />{/if}
							</li>
						{/each}
					</ul>
					{#each item.acquisition.filter((g) => g.kind === 'buy') as group (group.key)}{@render pages(group, m.method.buy)}{/each}
				</div>
			{/if}
			{#if better && betterPage}
				<div class="line" data-better>
					<h3 {lang}>{words.better}</h3>
					<div>
						<ol class="ladder">
							{#each better.grades as { target, use }, i (i)}
								<li class={{ here: isHere(target) }} aria-current={isHere(target) ? 'true' : undefined}>
									{#if target}<TargetLink {target} page={betterPage} />{:else}<span {lang}>{words.gradeNames[i]}</span>{/if}
									{#if use > 0}<small {lang}>{words.byUse.replace('{n}', String(use))}</small>{/if}
								</li>
							{/each}
						</ol>
						{#if better.lines.length > 0}<p {lang}>{words.thenLines.replace('{grade}', words.gradeNames[better.grades.length - 1] ?? '').replace('{n}', String(better.lines[0]!.length))}</p>{/if}
						{#each better.lines as steps, l (l)}
							<ol class="offers">
								{#each steps as { target, costs }, i (i)}
									<li class={{ here: isHere(target) }} aria-current={isHere(target) ? 'true' : undefined}><div class="who"><TargetLink {target} page={betterPage} /></div><Slots slots={costs} pictured page={betterPage} /></li>
								{/each}
							</ol>
						{/each}
					</div>
				</div>
			{/if}
			{#if making === 'each'}<div class="line"><h3>{m.method.craft}</h3><p class="open" {lang}>{words.eachMade}</p></div>{/if}
			{#if made.length + benches.length > 0}
				<div class="line">
					<h3>{m.method.craft}</h3>
					<ul class="offers">
						{#each made.slice(0, MADE) as row, i (i)}{@render madeOf(row, i)}{/each}
						{#if made.length > MADE}
							<li class="others"><details><summary {lang}>{words.see.replace('{n}', String(made.length - MADE))}</summary><ul class="offers">{#each made.slice(MADE) as row, i (i)}{@render madeOf(row, i + MADE)}{/each}</ul></details></li>
						{/if}
						{#if made.length > 1 && !byStation}<li class="others open" {lang}>{words.madeApart}</li>{/if}
						{#each benches as bench, i (i)}<li><div class="who">{@render sellerOf(bench, words.bench)}</div></li>{/each}
					</ul>
				</div>
			{/if}
			{#if recipe.length > 0}
				<div class="line">
					<h3>{m.item.recipe}</h3>
					<ul class="offers">
						{#each recipe as row, i (i)}
							<li>
								<div class="who">
									{#each row.holders ?? [] as { target }, h (h)}<TargetLink {target} {page} />{/each}
									{#if row.via.state === 'resolved'}{#if row.via.ref.type === 'character'}<Giver who={row.via} face={faces[row.via.ref.id] ?? null} {page} />{:else}<ViaLink via={row.via} level={row.level} {page} />{/if}
									{:else if !row.holders?.length}<span {lang}>{words.price}</span>{/if}
									{#if row.level !== null}<small>{m.level} {row.level}</small>{/if}
								</div>
								{#if row.costs?.length}<Slots slots={row.costs} pictured {page} />{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			{#if levels.length > 0}
				<div class="line" {lang}>
					<h3>{words.atLevel}</h3>
					<ul class="offers">{#each levels as l, i (i)}<li><span>{levelOf(l)}</span><small>{l.gives ? words.levelOf.gets : words.levelOf.opened}</small></li>{/each}</ul>
				</div>
			{/if}
			{#each others as { group, title, rows } (group.key)}
				<div class="line" id={group.key}>
					<h3>{title}</h3>
					<div><GivenWays {rows} {page}>{#snippet after(a)}{#if a.costs?.length}<Slots slots={a.costs} pictured {page} />{/if}{/snippet}</GivenWays>{@render pages(group, title)}</div>
				</div>
			{/each}
			{#each unknown as group (group.key)}<div class="line"><h3>{m.method[group.kind]}</h3><p class="open" {lang}>{words.unknownWay}</p></div>{/each}
			{#each linkTiles(sources) as g (g.title)}{@render linked(g)}{/each}
			{#if linksLeft(sources).length > 0}<div class="line wide lines"><ItemLinkList claims={linksLeft(sources)} {page} /></div>{/if}
		</section>
		<section class="part" data-group="use">
			<h2 {lang}>{words.titles.use}</h2>
			{#each uses as { group, tiles } (group.key)}
				<div class={['line', { long: tiles.length > LONG }]} id={group.key}><h3 lang={useTitles[group.kind] ? lang : undefined}>{useTitles[group.kind] ?? m.use[group.kind]} <small><Digits text={String(group.total)} {page} /></small></h3><div><Tiles {tiles} {page} />{@render pages(group, m.use[group.kind])}</div></div>
			{/each}
			{#each gifts as { group, title, tiles } (title)}<div class="line"><h3>{title}</h3><div><Tiles {tiles} {page} />{@render pages(group, title)}</div></div>{/each}
			{#if goes && goesPage}{#each goes.takers as { kind, total, things } (kind)}<div class={['line', { long: things.length > LONG }]}><h3>{m.screen.takers}: {m.item.kinds[kind]} <small>{total}</small></h3><Tiles tiles={asTarget(things)} page={goesPage} /></div>{/each}{/if}
			{#each linkTiles(moreUses, uses.flatMap((u) => u.tiles)).filter((g) => g.kind !== 'recycle_for') as g (g.title)}{@render linked(g)}{/each}
			{#each taken as { group, title, tiles } (group.key)}<div class={['line', { long: tiles.length > LONG }]} id={group.key}><h3>{title} <small>{group.total}</small></h3><div><Tiles {tiles} {page} />{@render pages(group, title)}</div></div>{/each}
			{#if linksLeft(moreUses).length > 0}<div class="line wide lines"><ItemLinkList claims={linksLeft(moreUses)} {page} /></div>{/if}
			{#if item.plant}<div class="line wide lines"><PlantLikes {item} choices={[]} {small} {page} /></div>
			{:else if item.likedBy}<div class="line"><h3>{m.plants.likedBy}</h3><div><Tiles tiles={item.likedBy.examples.map((target) => ({ target }))} {page} />{#if item.likedBy.total > item.likedBy.examples.length}<small>{m.screen.andOthers}</small>{/if}</div></div>{/if}
			{#if item.instrument?.value}<div class="line"><h3>{m.songs.prefers}</h3><ol>{#each item.instrument.value.parts as part, i (i)}<li>{m.songs.part[part]}</li>{/each}</ol></div>{/if}
			{#if item.systems}<div class="line wide lines"><ItemSystems systems={item.systems} just={['house', 'building', 'harvestSource', 'offering', 'mount', 'emote']} seen={item} waysListed={hasAllWays(item)} giftsBelow={giftsWith(item)} {page} /></div>{/if}
			{#if item.song}<div class="line wide lines"><SongFine {item} {page} /></div>{/if}
		</section>
		<section class="part" data-group="leave">
			<h2 {lang}>{words.titles.leave}</h2>
			{#if sold.length > 0}<div class="line"><h3>{m.sell}</h3><div>{#each sold as slots, i (i)}<Slots {slots} pictured {page} />{/each}{#if item.sellMenu}<SellMenu menu={item.sellMenu} {page} />{/if}</div></div>
			{:else if item.sellMenu}<div class="line wide"><SellMenu menu={item.sellMenu} {page} /></div>{/if}
			{#each linkTiles(moreUses).filter((g) => g.kind === 'recycle_for') as g (g.title)}{@render linked(g)}{/each}
			{#each needs as { title, slots }, i (i)}<div class="line"><h3>{title}</h3><Slots {slots} pictured {page} /></div>{/each}
		</section>
	</div>
	<section class="part" data-group="near">
		<h2 {lang}>{words.titles.near}</h2>
		{#if goes?.set && goesPage}<div class="line"><h3>{m.screen.sameSet}</h3><Tiles tiles={asTarget(goes.set.things)} page={goesPage} /></div>{/if}
		{#if firstDyes.length > 0}<div class="line"><h3>{m.details.first}</h3><Tiles tiles={firstDyes} {page} /></div>{/if}
		<div class="line wide lines"><Backlinks fold entity={naming} {pages} {heading} {dialogues} {page} /></div>
		<div class="line wide lines">
			{#each item.said ?? [] as label, i (i)}<p><GameText word={page.labelOf(label)} {page} /></p>{/each}
			<ItemTexts {item} description={about ? (page.textOf(item, about)?.text ?? null) : null} {page} />
		</div>
	</section>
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
	.stands {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.8rem;
	}
	.details {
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
	/* Each kind of information has its place, the same for every thing. */
	.part {
		margin-bottom: 1rem;
		padding: 0.9rem 1.2rem 1rem;
		border-radius: 1.2rem;
		background: var(--card, var(--button));
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 27rem), 1fr));
		gap: 1rem;
		align-items: start;
		margin-bottom: 1rem;
	}
	.columns > .part {
		margin: 0;
	}
	/* So many things take the whole width, below the others. */
	.columns > .part:has(> .long) {
		grid-column: 1 / -1;
		order: 1;
	}
	.line.wide > :global(*:last-child) {
		margin-bottom: 0;
	}
	/* A line, or a whole place, that has nothing to say of this thing. */
	.line:not(:has(*)),
	.line.wide:not(:has(:global(:is(a, p, li, dd, h2, h3, button)))),
	.part:not(:has(> .line > *)):not(.basic) {
		display: none;
	}
	.part > :global(h2) {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
	}
	.line {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr);
		gap: 0.3rem 1rem;
		padding: 0.6rem 0;
		border-top: 2px solid var(--page, var(--button));
	}
	.line.wide,
	.line.long {
		display: block;
	}
	.line > h3 {
		margin: 0.35rem 0 0;
		font-size: 1rem;
	}
	.line :global(h3 small) {
		font-weight: 400;
		color: var(--quiet);
	}
	.lines :global(:is(h2, h3)) {
		margin: 0.4rem 0 0.2rem;
		font-size: 1rem;
	}
	.lines :global(p) {
		margin: 0.2rem 0;
	}
	.facts-of {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: 0.7rem 1.2rem;
		margin: 0;
	}
	dt {
		font-size: 0.875rem;
		color: var(--quiet);
	}
	.open {
		margin: 0.35rem 0 0;
		color: var(--quiet);
	}
	.stars {
		color: #b36b00;
	}
	.line :global(ul) {
		margin-block: 0;
	}
	.note {
		padding: 0.1rem 0.6rem;
		border-radius: 1rem;
		background: var(--card, var(--button));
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
	.ladder {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	.ladder > li {
		display: grid;
		align-content: center;
		padding: 0.4rem 0.6rem;
		border-radius: 0.8rem;
		background: var(--page, var(--button));
	}
	.ladder ~ p {
		margin: 0.7rem 0 0.3rem;
	}
	.offers + .offers {
		margin-top: 0.8rem;
	}
	.offers > .here,
	.ladder > .here {
		outline: 2px solid currentColor;
	}
	.offers > .others {
		display: block;
		margin: 0;
		padding-inline: 0;
		background: none;
	}
	summary {
		min-height: 2.75rem;
		align-content: center;
		cursor: pointer;
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2rem 0.6rem;
	}
	dd {
		margin: 0;
	}
	@media (max-width: 45rem) {
		.part {
			padding: 0.8rem 0.8rem 0.6rem;
		}
		.line {
			grid-template-columns: minmax(0, 1fr);
		}
		.facts-of {
			grid-template-columns: 1fr 1fr;
		}
	}
	.details :global(a) {
		overflow-wrap: anywhere;
	}
</style>
