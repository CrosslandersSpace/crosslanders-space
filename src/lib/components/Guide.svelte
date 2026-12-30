<script lang="ts">
	import type { Locale } from '../contracts/locales.ts';
	import { said } from '../languages/plaza.ts';
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import { inLanguage } from '../languages/mark.ts';
	import { viewById } from '../contracts/views.ts';
	import { filterQuery, NO_FILTER } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, OPENINGS, questQuery } from '../quest-address.ts';
	import { SONGS } from '../search-address.ts';
	import type { GuideContent } from '../server/editorial/guide.ts';
	import type { Choice } from '../talk/choices.ts';
	import { firstChoices, listOf } from '../talk/first.ts';
	import { linksOf } from '../talk/guide-links.ts';
	import { say, sayArticle, type Piece } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';

	/** Nibbit explains how the game works, one mechanism at a time and in no order. `here`: the address without a choice. */
	let {
		content,
		here,
		title,
		language,
		page
	}: { content: GuideContent; here: string; title: string; language: Locale; page: PageContext } = $props();
	const m = $derived(page.m.talk.start);
	const own = $derived(page.m.articles);
	/** Ways in for somebody who looks for one thing. */
	const TOPICS = ['G13', 'G02', 'I01V', 'G07', 'G06', 'G05'] as const;
	/** Lists that are narrowed already. What stands in them is from the game files, and their order is none of the game. */
	const quests = $derived(`/${page.locale}/${viewById('G02').path}`);
	const inputs = $derived(page.m.guidance.input);
	const lists = $derived([
		...TOPICS.map((id) => ({ href: `/${page.locale}/${viewById(id).path}`, words: said(viewById(id).title, language) })),
		{ href: quests + OPENINGS, words: page.m.openings.find },
		{ href: `/${page.locale}/${viewById('I01V').path}${SONGS}`, words: page.m.songs.list },
		{ href: quests + questQuery({ ...ALL_QUESTS, kind: 'campaign' }), words: own.ways.main },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'completion' }), words: own.ways.completion },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'recipe' }), words: `${own.ways.recipe} (${page.m.systems.mark.candidate})` },
		...(['keyboard', 'gamepad', 'touch'] as const).map((input) => ({
			href: `/${page.locale}/${viewById('G13').path}${filterQuery('tutorials', { ...NO_FILTER, marks: [`input:${input}`] })}`,
			words: own.ways.controls(inputs[input])
		}))
	]);

	type Step = { pieces: Piece[]; links?: Choice[]; choices: Choice[]; /** The questions of the place, and not those of this step. */ asks?: boolean; back: string; doubts?: string[]; below?: 'lists' };
	const step = $derived.by((): Step => {
		const { ask, show } = content.at;
		if (show === 'lists') return { pieces: say(m.listsHi, language), choices: [], back: here, below: 'lists', doubts: [own.ways.note] };
		const shared = { choices: [...firstChoices('start', here, language, page.m, { now: ask }), { href: `${here}?show=lists`, words: m.lists }], asks: true, back: `/${page.locale}#island` };
		if (ask === null) return { pieces: say(said(TALK.start.hi, language), language), ...shared };
		const written = content.articles;
		return {
			pieces: written.length > 0 ? written.flatMap(sayArticle) : say(said(TALK.start.asks!.find((a) => a.id === ask)!.answer, language), language),
			links: linksOf(ask, page.locale, language, page.m),
			...shared,
			doubts: written.map((a) => `${own.translation[a.translation](inLanguage(LOCALE_NAMES[a.lang], a.lang))} · ${own.revision(a.revision)}`)
		};
	});
	const back = $derived({ href: step.back, words: step.back.endsWith('#island') ? page.m.talk.plaza : page.m.talk.back });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet below()}
	<ul class="links">{#each lists as { href, words } (href)}<li><a {href}>{words}</a></li>{/each}</ul>
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
	<Talk who={said(TALK.start.who, language)} pieces={step.pieces} links={step.links} doubts={[...(content.sample ? [own.sample] : []), ...(step.doubts ?? [])]} below={step.below ? below : undefined} {page}>
		<TalkChoices label={page.m.talk.choices} list={step.asks ? listOf('start') : undefined} choices={step.choices} />
	</Talk>
</GameScreen>
