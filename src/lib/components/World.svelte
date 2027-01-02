<script lang="ts">
	import { spoken } from '../hints.ts';
	import { said } from '../languages/plaza.ts';
	import { dialoguePath } from '../contracts/links.ts';
	import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
	import { inLanguage } from '../languages/mark.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, questQuery } from '../quest-address.ts';
	import type { Teller } from '../server/editorial/stories.ts';
	import type { WorldContent } from '../server/editorial/world.ts';
	import type { Choice } from '../talk/choices.ts';
	import { firstChoices, listOf } from '../talk/first.ts';
	import { say, sayArticle, type Piece } from '../talk/sayings.ts';
	import { isHosted, PLACES } from '../waystation/places.ts';
	import { FOLK, TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Residents from './Residents.svelte';
	import StoryChapters from './StoryChapters.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';

	/** The world and its stories, as Eudora tells them: one answer at a time, and what can be asked next. */
	let {
		content,
		dialogues,
		here,
		title,
		language,
		page
	}: { content: WorldContent; /** Quests of the article that have a dialogue. */ dialogues: string[]; here: string; title: string; language: Locale; page: PageContext } = $props();
	const m = $derived(page.m.talk);
	const own = $derived(page.m.articles);
	const world = $derived(TALK.world);
	/** Of an interface that is not translated the words are English. */
	const tell = (words: { ja: string; en: string }): Piece[] => say(said(words, language), language);

	/** Somebody whom the game introduces lives here, spirit or not. */
	const isResident = ({ ref, nature, portrait }: Teller) => nature !== 'spirit' || portrait !== null || page.textOf(ref, 'bio') !== null;
	const byName = (a: Teller, b: Teller) =>
		Number(!a.portrait) - Number(!b.portrait) || (page.nameOf(a.ref) ?? '').localeCompare(page.nameOf(b.ref) ?? '', page.locale);
	/** Where the facts about a topic are. */
	const LISTS = (['G05', 'G11'] as const).map(viewById);

	type Step = { heading?: { words: string; lang?: Locale | undefined }; pieces: Piece[]; choices: Choice[]; /** The questions of the place, and not those of this step. */ asks?: boolean; links?: Choice[]; far?: Choice[]; back: string; doubts?: string[]; face?: Teller['portrait']; below?: 'faces' | 'chapters'; faces?: Teller[] };
	const step = $derived.by((): Step => {
		const c = content;
		if (c.story) {
			const { of, parts, portrait } = c.story;
			const name = of ? (page.nameOf(of) ?? page.m.unknown) : page.m.stories.main;
			const self = `${here}?story=${of?.id ?? 'main'}`;
			const titleOf = (p: (typeof parts)[number]) => (of ? page.m.stories.story : [page.m.stories.from[p.from], ...(p.whose ? [page.spokenOf(p.whose.ref) ?? page.m.unknown] : [])].join(' '));
			if (c.part !== null)
				return {
					pieces: say(m.world.chaptersHi, language),
					choices: [],
					back: self,
					below: 'chapters',
					doubts: [page.m.stories[parts[c.part]!.from]]
				};
			const chapters = parts.map((p, i): Choice => ({ href: `${self}&part=${i}`, words: titleOf(p), small: `${m.world.quests(p.chapters.length)}${of ? ` · ${m.world.spoilers}` : ''}` }));
			if (!of) return { pieces: say(m.world.mainHi, language), choices: chapters, back: here };
			const bio = page.textOf(of, 'bio');
			const about = FOLK.find((f) => said(f.who, page.locale) === name)?.about;
			const record = page.pathOf(of);
			return {
				face: portrait,
				pieces: [
					...(about ? tell(about) : []),
					...(bio ? say(bio.text, bio.fallback ?? page.locale, { quote: true }) : []),
					...(about || bio ? [] : say(m.world.nobody((of && page.spokenOf(of)) ?? name), language))
				],
				links: [
					...(record ? [{ href: record, words: page.m.stories.record }] : []),
					{ href: `/${page.locale}/${viewById('G02').path}${questQuery({ ...ALL_QUESTS, giver: of.id })}`, words: page.m.stories.others }
				],
				choices: chapters,
				back: `${here}?show=people`
			};
		}
		if (c.article) {
			const { article, step, steps } = c;
			const self = `${here}?article=${article.id}`;
			const told = dialogues.flatMap((id): Choice[] => {
				const word = page.wordOf({ type: 'quest', id });
				return word ? [{ href: dialoguePath(id, page.locale), words: `${page.m.dialogue.title}: ${spoken(word)}`, small: m.world.spoilers, go: true }] : [];
			});
			return {
				heading: { words: article.title, lang: article.lang },
				pieces: sayArticle(article),
				far:
					steps.length > 0
						? [{ href: self, words: own.noSpoilers, now: step === null }, ...steps.map(({ id, title }): Choice => ({ href: `${self}&step=${id}`, words: title, lang: article.lang, now: step === id }))]
						: [],
				choices: told,
				back: here,
				doubts: [
					...(c.sample ? [own.sample] : []),
					own.worldNote,
					...(steps.length > 0 ? [own.howFarNote] : []),
					`${own.translation[article.translation](inLanguage(LOCALE_NAMES[article.lang], article.lang))} · ${own.revision(article.revision)}`
				]
			};
		}
		const { ask, show, topics, stories } = c;
		const named = stories.tellers.filter((t) => page.wordOf(t.ref)).sort(byName);
		const doubts = c.sample ? [own.sample] : [];
		const listed = (id: (typeof LISTS)[number]['id']): Choice[] => LISTS.flatMap((v) => (v.id === id ? [{ href: `/${page.locale}/${v.path}${id === 'G11' ? '?list=landmarks' : ''}`, words: id === 'G11' ? page.m.systems.sections.landmarks : said(v.title, language) }] : []));
		/** An article that no question leads to is a question of its own. */
		const asked = new Set(world.asks!.map((a) => a.topic));
		const choices = [
			...firstChoices('world', here, language, page.m, { lacks: stories.main > 0 ? [] : ['story'], now: ask }),
			...topics.filter((t) => !asked.has(t.topic)).flatMap((t) => t.articles.map((a): Choice => ({ href: `${here}?article=${a.id}`, words: a.title, lang: a.lang })))
		];
		if (ask !== null) {
			const { answer, topic } = world.asks!.find((a) => a.id === ask)!;
			return {
				pieces: tell(answer),
				links: [
					...(topic ? topics.flatMap((t) => (t.topic === topic ? t.articles : [])) : []).map((a): Choice => ({ href: `${here}?article=${a.id}`, words: m.world.deeper, small: a.title, lang: a.lang })),
					...(ask === 'wilderness' ? [{ href: `/${page.locale}/${viewById('G01').path}?ask=wilds`, words: m.world.deeper }] : [])
				],
				choices,
				asks: true,
				back: `/${page.locale}#island`,
				doubts
			};
		}
		if (show === 'people' || show === 'spirits') {
			const [residents, spirits] = [named.filter(isResident), named.filter((t) => !isResident(t))];
			if ((show === 'people' ? residents : spirits).length === 0) return { pieces: say(page.m.articles.none, language), choices: [], back: here };
			return {
				pieces: say(show === 'people' ? m.world.peopleHi : m.world.spiritsHi, language),
				choices: show === 'people' && spirits.length > 0 ? [{ href: `${here}?show=spirits`, words: m.world.spirits(spirits.length) }] : [],
				links: show === 'people' ? listed('G05') : [],
				back: show === 'people' ? here : `${here}?show=people`,
				below: 'faces',
				faces: show === 'people' ? residents : spirits
			};
		}
		if (show === 'ways')
			return {
				pieces: say(m.world.waysHi, language),
				choices: PLACES.flatMap(({ id, path, title }): Choice[] => (isHosted(id) && id !== 'world' ? [{ href: `/${page.locale}/${path}`, words: said(title, language), sign: id }] : [])),
				back: here
			};
		return { pieces: tell(world.hi), choices, asks: true, back: `/${page.locale}#island`, doubts };
	});
	const back = $derived({ href: step.back, words: step.back.endsWith('#island') ? m.plaza : m.back });
</script>

{#snippet below()}
	{#if step.faces}<Residents tellers={step.faces} {here} {page} />{:else if content.story && content.part !== null}<StoryChapters part={content.story.parts[content.part]!} {page} />{/if}
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
		<Talk who={said(world.who, language)} pieces={step.pieces} heading={step.heading ?? null} face={step.face ?? null} links={step.links ?? []} doubts={step.doubts ?? []} below={step.below ? below : undefined} {page}>
			{#if step.far}<TalkChoices label={own.howFar} shown choices={step.far} />{/if}
			<TalkChoices label={m.choices} list={step.asks ? listOf('world') : undefined} choices={step.choices} />
		</Talk>
</GameScreen>
