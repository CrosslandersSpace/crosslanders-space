<script lang="ts">
	import { said } from '../languages/plaza.ts';
	import type { Snippet } from 'svelte';
	import finder from '../../client/people.ts?worker&url';
	import screen from '../../client/screen.ts?worker&url';
	import type { Back } from '../back.ts';
	import { backHref } from '../back.ts';
	import { byPortrait } from '../people-order.ts';
	import { viewById } from '../contracts/views.ts';
	import type { EntityRef, Preference, Target } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Person } from '../server/read-model/person.ts';
	import type { CharacterPage } from '../server/read-model/read.ts';
	import AboutPage from './AboutPage.svelte';
	import Aside from './Aside.svelte';
	import GamePane from './GamePane.svelte';
	import GameScreen from './GameScreen.svelte';
	import GameTabs from './GameTabs.svelte';
	import Mention from './Mention.svelte';
	import PeopleTiles from './PeopleTiles.svelte';
	import PersonGifts from './PersonGifts.svelte';
	import PersonLevels from './PersonLevels.svelte';
	import PersonQuests from './PersonQuests.svelte';
	import PersonSign from './PersonSign.svelte';
	import PlaceIcon from './PlaceIcon.svelte';
	import QuestionsAbout from './QuestionsAbout.svelte';
	import WhereLine from './WhereLine.svelte';

	/**
	 * The screen of a person: left everybody with a friendship, in the middle the person with what they like, right the levels
	 * of the friendship. `more`: all else that is known, behind the second tab.
	 */
	let {
		entity,
		person,
		people,
		portraits,
		small,
		heading,
		more,
		sample,
		from = null,
		personPage,
		peoplePage,
		page
	}: {
		entity: CharacterPage;
		person: Person;
		people: EntityRef[];
		portraits: Record<string, Picture>;
		small: Record<string, Picture>;
		heading: Snippet;
		more: Snippet;
		sample: boolean;
		from?: Back | null;
		/** The names of what the levels bring. */
		personPage: PageContext;
		peoplePage: PageContext;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	const p = $derived(m.person);
	const view = viewById('G05');
	const portrait = $derived(portraits[entity.id] ?? null);
	const back = $derived(from ? { href: backHref(from, page.locale), words: m.filter.back(from.view ? said(from.view.title, page.locale) : m.search.site) } : { href: `/${page.locale}/${view.path}`, words: m.screen.toList });
	const named = $derived([...people].sort(byPortrait(portraits, peoplePage)));
	const shop = $derived(entity.shops.length > 0);
	/** Longer than three heights of the window: then one looks for a name. */
	const many = $derived(named.length > 24);
	/** Gifts that are named, and apart from them those that only meet a condition: a list of possibilities. What somebody loves is not said again to be liked. */
	const loved = $derived(new Set((entity.gifts ?? []).flatMap((r) => (r.preference === 'favorite' ? r.direct : [])).flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : []))));
	const liked = $derived(
		(['favorite', 'like'] satisfies Preference[]).flatMap((preference) => {
			const rules = (entity.gifts ?? []).filter((r) => r.preference === preference);
			const idsOf = (targets: Target[]) => new Map(targets.flatMap((t) => (t.state === 'resolved' ? [[t.ref.id, t] as const] : [])));
			const direct = idsOf(rules.flatMap((r) => r.direct));
			const possible = [...idsOf(rules.flatMap((r) => r.candidates))].flatMap(([id, t]) => (direct.has(id) || (preference === 'like' && loved.has(id)) ? [] : [t]));
			const rows = [{ byCondition: false, things: [...direct.values()] }, { byCondition: true, things: possible }].filter((row) => row.things.length > 0);
			return rows.length > 0 ? [{ preference, rows }] : [];
		})
	);
	/** Of more than one friendship each needs its own table. */
	const friendships = $derived(person.friendships);
	const GOODS = 'goods';
	const usable = $derived(friendships.some(({ levels }) => levels.some((l) => l.usable.length > 0)));
	const byLevel = $derived(friendships.some(({ levels }) => levels.some((l) => l.quests.length > 0)));
</script>

{#snippet levelSign()}<PersonSign of="friend" />{/snippet}
{#snippet aboutSign()}<PersonSign of="unlocks" />{/snippet}
{#snippet levels()}
	{#if person.always.length > 0}
		<p class="always"><PersonSign of="friend" />{p.always}{#each person.always as { target, from: least, to }, i (i)}<Mention {target} amount={quantityText({ state: 'given', value: least }, m) + (to === least ? '' : `–${to}`)} picture={target.state === 'resolved' ? small[target.ref.id] : undefined} page={personPage} />{/each}</p>
	{/if}
	{#each friendships as { id, levels } (id)}<PersonLevels {levels} products={person.texts.products} {small} goods={person.goods.length > 0 ? GOODS : null} page={personPage} />{/each}
	{#if person.unnamed > 0}<Aside words={m.openings.allUnnamed(person.unnamed)} about={p.unlocks} />{/if}
	{#if usable}<Aside words={p.usable} about={p.unlocks} />{/if}
	{#if byLevel}<Aside words={m.questMap.levelNote} about={p.quests} />{/if}
	{#if person.loose.length > 0}
		<h2 class="loose-title">{p.loose}</h2>
		<div class="loose"><PersonQuests quests={person.loose} {small} page={personPage} /></div>
	{/if}
{/snippet}
{#snippet about()}
	{@render more()}
	<div class="asks"><QuestionsAbout about={{ type: 'character', id: entity.id }} {page} /></div>
{/snippet}

<svelte:head><script type="module" src={screen}></script>{#if many}<script type="module" src={finder}></script>{/if}</svelte:head>
<GameScreen form="menu" chosen wide {back} away={from !== null}>
	<!-- Read first: who it is. -->
	<GamePane name="thing" key={entity.id} label={p.look}>
		<div class="person">
			{#if portrait}<img src={portrait.path} width={portrait.width} height={portrait.height} alt="" fetchpriority="high" />{/if}
			<div class="card"><div class="moves">
				{@render heading()}
				<WhereLine stands={entity.stands} {page} />
				{#each liked as { preference, rows } (preference)}
					<div class="gifts">
						<h2>{m.preference[preference]}</h2>
						{#each rows as { byCondition, things } (byCondition)}
							{#if byCondition}<Aside words={m.meetsCondition} about={m.preference[preference]} />{/if}
							<PersonGifts things={things.map((target) => ({ target }))} remark={byCondition ? m.meetsCondition : undefined} {small} {page} />
						{/each}
					</div>
				{/each}
			</div></div>
		</div>
	</GamePane>
	<GamePane name="facts" key={entity.id} label={p.facts}>
		{#if sample}<p class="note">{m.sampleData}</p>{/if}
		{#if friendships.length > 0 || person.loose.length > 0}
			<div class="tall"><GameTabs label={p.tabs.label} tabs={[{ id: 'levels', word: p.tabs.levels, sign: levelSign, body: levels }, { id: 'about', word: shop ? p.tabs.shop : p.tabs.about, sign: aboutSign, body: about }]} /></div>
		{:else}{@render about()}{/if}
		<!-- Opened by the numbers in the levels. -->
		{#if person.goods.length > 0}
			<div id={GOODS} class="goods" popover role="dialog" aria-labelledby="goods-title"><div class="moves">
				<div class="goods-head"><h2 id="goods-title">{p.goods}</h2><button type="button" popovertarget={GOODS} popovertargetaction="hide" aria-label={m.item.bag.close}>×</button></div>
				<p class="note">{p.goodsNote}</p>
				<PersonGifts things={person.goods} {small} page={personPage} />
			</div></div>
		{/if}
		<AboutPage {page} />
	</GamePane>
	<GamePane name="list" key="people" label={p.choose}>
		<div class="head"><PlaceIcon id="world" /><p>{said(view.title, page.locale)}</p></div>
		{#if many}
			<form role="search" action="/{page.locale}/search" method="get" data-people>
				<input type="hidden" name="type" value="character" />
				<input type="search" name="q" maxlength={MAX_TEXT} autocomplete="off" placeholder={p.find} aria-label={p.find} />
			</form>
			<p class="nobody" role="status" data-nobody={p.nobody}></p>
		{/if}
		<PeopleTiles people={named} {portraits} current={entity.id} page={peoplePage} />
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
		<p><a class="rest" href="/{page.locale}/{view.path}">{p.others}</a></p>
	</GamePane>
</GameScreen>

<style>
	.person {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		height: 100%;
	}
	/* Never larger than the picture is. The card covers its lower edge, so that nobody ends in the air. */
	.person > img {
		display: block;
		flex: none;
		align-self: center;
		max-width: 100%;
		height: auto;
		margin-block-end: -1.25rem;
		filter: drop-shadow(0 0.6rem 0.4rem var(--shadow));
	}
	.card {
		position: relative;
		display: flex;
		flex: 0 1 auto;
		min-height: 0;
		overflow: hidden;
		padding: 0;
		border-radius: 1.6rem;
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	/* Inside the round corners, so that the bar does not stand in them. */
	.moves {
		position: relative;
		flex: 1;
		min-width: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		padding: 0.75rem 1rem;
	}
	.moves > :global(h1) {
		margin: 0 0 0.25rem;
		font-size: 1.5rem;
		line-height: 1.25;
		text-align: center;
	}
	.gifts h2 {
		margin: 0.35rem 0 0;
		font-size: 0.875rem;
	}
	.goods {
		width: min(40rem, 100% - 1.5rem);
		overflow: hidden;
		margin: auto;
		padding: 0;
		border: 0;
		border-radius: 1.6rem;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.3rem 0 var(--shadow);
	}
	.goods > .moves {
		max-height: 80svh;
		padding-block: 0 1rem;
	}
	.goods::backdrop {
		background: var(--veil);
	}
	.goods-head {
		position: sticky;
		z-index: 1;
		inset-block-start: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-block: 0.5rem 0.25rem;
		background: var(--paper);
	}
	.goods h2 {
		margin: 0;
		font-size: 1.0625rem;
	}
	.goods-head button {
		width: 2.75rem;
		height: 2.75rem;
		border: 0;
		border-radius: 50%;
		font-size: 1.4rem;
		line-height: 1;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	.goods-head button:hover {
		background: var(--chosen);
	}
	/* The levels need the height. */
	.tall > :global([data-tabs] > nav) {
		margin-block: 0 0.25rem;
	}
	/* A bubble that points to who is asked about: beside it, or above it on a narrow window. */
	.asks {
		position: relative;
		width: fit-content;
		max-width: 100%;
		margin-block: 1.25rem 0.75rem;
		margin-inline-start: 0.9rem;
		border-radius: 1.4rem;
		background: var(--button);
	}
	.asks::before {
		content: '';
		position: absolute;
		inset: 0.9rem 100% auto auto;
		width: 0.9rem;
		height: 1.2rem;
		background: inherit;
		clip-path: polygon(0 50%, 100% 0, 100% 100%);
	}
	.asks > :global(section) {
		margin: 0;
		padding: 0.25rem 1.1rem;
		border: 0;
		background: none;
	}
	.asks :global(:is(p, ul)) {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rest {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding-inline: 0.5rem;
	}
	.loose-title {
		margin: 1.25rem 0 0.4rem;
		font-size: 1rem;
	}
	.loose > :global(ul) {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		gap: 0.4rem 1rem;
	}
	.always {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.6rem;
		margin: 0;
		font-size: 0.875rem;
	}
	input[type='search'] {
		width: 100%;
		min-height: 2.75rem;
		margin-block-end: 0.5rem;
		padding-inline: 1rem;
		border: 1px solid var(--quiet);
		border-radius: 1.4rem;
		color: var(--ink);
		background: var(--paper);
	}
	.nobody:empty {
		display: none;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-block-end: 0.4rem;
	}
	.head p {
		margin: 0;
		font-size: 1.0625rem;
		font-weight: 700;
	}
	.head :global(svg) {
		width: 1.4rem;
		fill: currentColor;
	}
	@media (max-width: 52rem) {
		.person {
			padding-inline: 0.75rem;
		}
		/* The face stands above, so the names of the first row need the room of larger pictures. */
		.card :global([data-look='tiles'] > li > img) {
			width: 3.5rem;
			height: 3.5rem;
		}
	}
</style>
