<script lang="ts">
	import { GUIDE_PLACES } from '../contracts/articles.ts';
	import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
	import { viewById } from '../contracts/views.ts';
	import { filterQuery, NO_FILTER } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, OPENINGS, questQuery } from '../quest-address.ts';
	import { SONGS } from '../search-address.ts';
	import type { GuideContent } from '../server/editorial/guide.ts';
	import type { Choice } from '../talk/choices.ts';
	import { firstChoices, listOf } from '../talk/first.ts';
	import { say, sayArticle, type Piece } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';

	/** Nibbit shows the way through the first quests, one at a time, and tells about places. `here`: the address without a choice. */
	let {
		content,
		here,
		title,
		language,
		page
	}: { content: GuideContent; here: string; title: string; language: 'ja' | 'en'; page: PageContext } = $props();
	const m = $derived(page.m.talk.start);
	const own = $derived(page.m.articles);
	/** Ways in for somebody who looks for one thing. */
	const TOPICS = ['G13', 'G02', 'I01V', 'G07', 'G06', 'G05'] as const;
	/** Lists that are narrowed already. What stands in them is from the game files, and their order is none of the game. */
	const quests = $derived(`/${page.locale}/${viewById('G02').path}`);
	const inputs = $derived(page.m.guidance.input);
	const lists = $derived([
		...TOPICS.map((id) => ({ href: `/${page.locale}/${viewById(id).path}`, words: viewById(id).title[language] })),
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

	type Step = { pieces: Piece[]; heading?: { words: string; lang?: Locale | undefined } | null; choices: Choice[]; /** The questions of the place, and not those of this step. */ asks?: boolean; back: string; doubts?: string[]; below?: 'lists' };
	const step = $derived.by((): Step => {
		const { ask, show } = content.at;
		const asked = TALK.start.asks!;
		const written = content.places.filter((p) => p.articles.length > 0);
		if (content.place !== null) {
			const articles = content.places[0]!.articles;
			const at = GUIDE_PLACES.indexOf(content.place);
			return {
				heading: articles[0] ? { words: articles[0].title, lang: articles[0].lang } : { words: own.places[content.place] },
				pieces: articles.length > 0 ? articles.flatMap((a, i) => sayArticle(a).map((piece, j) => (i > 0 && j === 0 ? { ...piece, title: a.title } : piece))) : say(own.none, language),
				choices: [GUIDE_PLACES[at - 1], GUIDE_PLACES[at + 1]].flatMap((place): Choice[] => (place ? [{ href: `${here}?place=${place}`, words: own.places[place] }] : [])),
				back: `${here}?show=places`,
				doubts: articles.map((a) => `${own.translation[a.translation](LOCALE_NAMES[a.lang])} · ${own.revision(a.revision)}`)
			};
		}
		const choices = [
			...firstChoices('start', here, language, page.m, { lacks: written.length > 0 ? [] : ['places'], now: ask }),
			{ href: `${here}?show=lists`, words: m.lists }
		];
		if (ask !== null) return { pieces: say(asked.find((a) => a.id === ask)!.answer[language], language), choices, asks: true, back: `/${page.locale}#island` };
		if (show === 'places') return { pieces: say(m.placesHi, language), choices: written.map(({ place }): Choice => ({ href: `${here}?place=${place}`, words: own.places[place] })), back: here };
		if (show === 'lists') return { pieces: say(m.listsHi, language), choices: [], back: here, below: 'lists', doubts: [own.ways.note] };
		return { pieces: say(TALK.start.hi[language], language), choices, asks: true, back: `/${page.locale}#island` };
	});
	const back = $derived({ href: step.back, words: step.back.endsWith('#island') ? page.m.talk.plaza : page.m.talk.back });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet below()}
	<ul class="links">{#each lists as { href, words } (href)}<li><a {href}>{words}</a></li>{/each}</ul>
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
	<Talk who={TALK.start.who[language]} pieces={step.pieces} heading={step.heading ?? null} doubts={[...(content.sample ? [own.sample] : []), ...(step.doubts ?? [])]} below={step.below ? below : undefined} {page}>
		<TalkChoices label={page.m.talk.choices} list={step.asks ? listOf('start') : undefined} choices={step.choices} />
	</Talk>
</GameScreen>
